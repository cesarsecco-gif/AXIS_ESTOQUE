import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
test('Lançamentos simultâneos e sessões que sobrevivem ao reinício',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'axis-campo-')),password=randomUUID()
 let child,url
 async function start(){
  child=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'0',ADMIN_PASSWORD:password,DATA_DIR:dir,BACKUP_HOURS:'0'}})
  const [line]=await once(child.stdout,'data')
  url='http://127.0.0.1:'+line.toString().trim().split(' ').at(-1)
 }
 async function stop(){const done=once(child,'exit');child.kill();await done}
 t.after(async()=>{if(child&&!child.killed)await stop();rmSync(dir,{recursive:true,force:true})})
 const jar={}
 async function post(who,path,b={},status=200){
  const r=await fetch(url+'/'+path,{method:'POST',headers:{cookie:jar[who]||'','Content-Type':'application/json','X-Axis':'1'},body:JSON.stringify({mode:'real',...b})})
  const data=await r.json()
  assert.equal(r.status,status,JSON.stringify(data))
  if(r.headers.has('set-cookie'))jar[who]=r.headers.get('set-cookie').split(';')[0]
  return data
 }
 await start()
 await post('admin','login',{login:'admin',password})
 await post('admin','user',{login:'balanca1',role:'balanca',password})
 await post('admin','user',{login:'campo1',role:'campo',password})
 await post('bal','login',{login:'balanca1',password})
 await post('campo','login',{login:'campo1',password})
 await post('admin','event',{rev:0,entry:{type:'survey',date:'2025-01-01',i:1,volume:100,density:1.5,note:'Abertura'}})
 // Os dois partem da mesma revisão; antes o segundo era recusado.
 const seen=(await post('bal','state')).state.rev,seen2=(await post('campo','state')).state.rev
 await post('bal','event',{rev:seen,entry:{type:'scale',date:'2025-01-02',i:1,doc:'T1',qty:10,note:'Frente A'}})
 const out=await post('campo','event',{rev:seen2,entry:{type:'load',date:'2025-01-02',i:1,doc:'T1',count:3,note:'Pá 1'}})
 assert.equal(out.state.events.length,3)
 // As regras do núcleo continuam valendo sobre o saldo atual.
 assert.match((await post('bal','event',{rev:seen,entry:{type:'scale',date:'2025-01-02',i:1,doc:'T1',qty:5,note:'x'}},400)).error,/Documento já registrado/)
 assert.match((await post('bal','batch',{rev:0,entries:[{date:'2025-01-03',i:1,doc:'T2',qty:4,note:'B'},{date:'2025-01-03',i:1,doc:'T1',qty:4,note:'B'}]},400)).error,/Linha 2/)
 await post('bal','batch',{rev:0,entries:[{date:'2025-01-03',i:1,doc:'T2',qty:4,note:'B'}]})
 await post('admin','event',{rev:0,entry:{type:'reversal',target:2,note:'Peso errado'}})
 assert.match((await post('admin','event',{rev:0,entry:{type:'reversal',target:2,note:'De novo'}},400)).error,/já estornado/)
 // Clientes antigos não podem limpar a operação pelo comando de simulação.
 await post('admin','reset',{mode:'sim',rev:5},400)
 // Sessões gravadas só como hash.
 const db=new DatabaseSync(join(dir,'axis.db'),{readOnly:true})
 const ids=db.prepare('SELECT id FROM sessions').all().map(x=>x.id)
 db.close()
 assert.equal(ids.length,3)
 for(const c of Object.values(jar))assert.ok(!ids.includes(c.split('=')[1]))
 // Reinício: ninguém precisa entrar de novo.
 await stop();await start()
 assert.equal((await post('bal','state')).state.events.length,5)
 await post('campo','state')
 // Troca de senha derruba as outras sessões do usuário, também depois do reinício.
 await post('bal2','login',{login:'balanca1',password})
 await post('bal2','password',{old:password,password:password+'x'})
 await post('bal','state',{},401)
 await post('bal2','state')
 await post('admin','user',{login:'campo1',role:'campo',active:false})
 await post('campo','state',{},401)
 await post('admin','logout')
 await post('admin','state',{},401)
})
