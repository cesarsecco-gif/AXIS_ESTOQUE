import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFileSync,writeFileSync,renameSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
test('Sessões, permissões, persistência e isolamento',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'axis-test-')),password=randomUUID()
 let child,url,cookie=''
 async function start(){
  child=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'0',BACKUP_HOURS:'0',ADMIN_PASSWORD:password,DATA_DIR:dir}})
  const [line]=await once(child.stdout,'data')
  url='http://127.0.0.1:'+line.toString().trim().split(' ').at(-1)
 }
 async function stop(){const done=once(child,'exit');child.kill();await done}
 t.after(async()=>{if(child&&!child.killed)await stop();rmSync(dir,{recursive:true,force:true})})
 async function post(path,b={},status=200){
  const r=await fetch(url+'/'+path,{method:'POST',headers:{cookie,'Content-Type':'application/json','X-Axis':'1'},body:JSON.stringify({mode:'real',...b})})
  assert.equal(r.status,status)
  if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
  return r.json()
 }
 await start()
 const mixModule=await fetch(url+'/usinas.mjs')
 assert.equal(mixModule.status,200)
 assert.match(mixModule.headers.get('content-type'),/javascript/)
 await post('state',{},401)
 await post('login',{login:'admin',password})
 await post('user',{login:'leitor',role:'consulta',password})
 const entry={type:'buy',date:'2025-01-01',doc:'NF',qty:10,i:7,note:'Teste'}
 await post('event',{rev:0,entry})
 await post('state',{mode:'sim'},400)
 await post('event',{mode:'sim',entry:{...entry,doc:'NF2'}},400)
 for(const path of ['reset','undo','adjust','import'])await post(path,{rev:1},403)
 await post('event',{rev:0,entry},400)
 const reset={confirmation:'ZERAR BASE',password,rev:1}
 await post('clear-operation',{...reset,password:'errada'},400)
 await post('clear-operation',{...reset,confirmation:''},400)
 await post('clear-operation',{...reset,rev:0},400)
 // Uma pasta de backups indisponível deve impedir o reset.
 writeFileSync(join(dir,'backups'),'indisponível')
 await post('clear-operation',reset,400)
 renameSync(join(dir,'backups'),join(dir,'bloqueio'))
 assert.equal((await post('state')).state.events.length,1)
 await stop();await start()
 await post('login',{login:'leitor',password})
 assert.equal((await post('state')).state.events.length,1)
 await post('event',{rev:2,entry},403)
 await post('clear-operation',reset,403)
 const reader=cookie
 await post('login',{login:'admin',password})
 const {safety}=await post('clear-operation',reset)
 assert.match(safety,/^axis-reset-/)
 await post('state',{},401)
 cookie=reader
 await post('state',{},401)
 await post('login',{login:'admin',password})
 const clean=await post('state')
 assert.equal(clean.state.events.length,0)
 assert.ok(clean.users.some(u=>u.login==='leitor'))
 assert.ok((await post('backups')).backups.some(x=>x.name===safety))
 const r=await fetch(url+'/restore',{method:'POST',headers:{cookie,'Content-Type':'application/octet-stream','X-Axis':'1'},body:readFileSync(join(dir,'backups',safety))})
 assert.equal(r.status,200)
 await post('login',{login:'admin',password})
 assert.equal((await post('state')).state.events[0].doc,'NF')
 await post('logout')
 await post('state',{},401)
})
