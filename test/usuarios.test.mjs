import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
test('Perfis, usinas, troca de senha, desativação e importação em lote',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'axis-test-')),password=randomUUID()
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'0',ADMIN_PASSWORD:password,DATA_DIR:dir}})
 const [line]=await once(child.stdout,'data')
 const url='http://127.0.0.1:'+line.toString().trim().split(' ').at(-1)
 t.after(async()=>{const done=once(child,'exit');child.kill();await done;rmSync(dir,{recursive:true,force:true})})
 async function as(login,pass){
  let cookie=''
  const post=async(path,b={},status=200)=>{
   const r=await fetch(url+'/'+path,{method:'POST',headers:{cookie,'Content-Type':'application/json','X-Axis':'1'},body:JSON.stringify({mode:'real',...b})})
   const data=await r.json()
   assert.equal(r.status,status,path+': '+JSON.stringify(data))
   if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
   return data
  }
  await post('login',{login,password:pass})
  return post
 }
 const admin=await as('admin',password)
 await admin('user',{login:'eng',role:'engenharia',password})
 await admin('user',{login:'solos',role:'usina',plants:['solos'],password})
 await admin('user',{login:'pesagem',role:'balanca',password})
 await admin('user',{login:'admin',role:'consulta'},400)
 const eng=await as('eng',password)
 const date='2025-01-02'
 let s=(await eng('event',{rev:0,entry:{type:'recipe',date,name:'BGS',unit:'t',plant:'solos',kg:{1:600}}})).state
 s=(await eng('event',{rev:s.rev,entry:{type:'recipe',date,name:'CBUQ Faixa C',unit:'t',plant:'asfalto',kg:{2:400}}})).state
 const usina=await as('solos',password)
 await usina('event',{rev:s.rev,entry:{type:'mix',date,recipe:1,qty:10,doc:'U1',note:'Frente'}},400)
 s=(await usina('event',{rev:s.rev,entry:{type:'mix',date,recipe:0,qty:10,doc:'U1',note:'Frente'}})).state
 await usina('event',{rev:s.rev,entry:{type:'reversal',target:s.events.at(-1).id,note:'x'}},403)
 const balanca=await as('pesagem',password)
 const entries=[{line:2,date,doc:'1',i:3,note:'Obra',qty:30,plate:'abc1d23',gross:45,tare:15},{line:3,date,doc:'2',i:3,note:'Obra',qty:20}]
 s=(await balanca('batch',{rev:s.rev,entries})).state
 assert.equal(s.events.at(-2).plate,'ABC1D23')
 const failed=await balanca('batch',{rev:s.rev,entries},400)
 assert.match(failed.error,/Linha 2/)
 assert.equal((await balanca('state')).state.events.length,s.events.length)
 s=(await eng('event',{rev:s.rev,entry:{type:'reversal',target:s.events.at(-1).id,note:'Ticket cancelado'}})).state
 assert.equal(s.events.at(-1).delta[3],20)
 const novo=randomUUID()
 await balanca('password',{old:'errada',password:novo},400)
 await balanca('password',{old:password,password:novo})
 await as('pesagem',novo)
 await admin('user',{login:'eng',role:'engenharia',active:false})
 await eng('state',{},401)
 const r=await fetch(url+'/login',{method:'POST',headers:{'Content-Type':'application/json','X-Axis':'1'},body:JSON.stringify({login:'eng',password})})
 assert.equal(r.status,400)
 const list=(await admin('state')).users
 assert.deepEqual(list.find(x=>x.login==='solos').plants,['solos'])
})
