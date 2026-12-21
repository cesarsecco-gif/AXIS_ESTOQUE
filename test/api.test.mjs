import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
test('Sessões, permissões, persistência e isolamento',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'axis-test-')),password=randomUUID()
 let child,url,cookie=''
 async function start(){
  child=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'0',ADMIN_PASSWORD:password,DATA_DIR:dir}})
  const [line]=await once(child.stdout,'data')
  url='http://127.0.0.1:'+line.toString().trim().split(' ').at(-1)
 }
 async function stop(){const done=once(child,'exit');child.kill();await done}
 t.after(async()=>{if(child&&!child.killed)await stop();rmSync(dir,{recursive:true,force:true})})
 async function post(path,b={},status=200){
  const r=await fetch(url+'/'+path,{method:'POST',headers:{cookie,'Content-Type':'application/json','X-Axis':'1'},body:JSON.stringify({mode:'sim',...b})})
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
 const adjusted=await post('adjust',{rev:1,id:1,qty:12})
 assert.equal(adjusted.state.events[0].delta[7],12)
 await post('adjust',{mode:'real',rev:0,id:1,qty:7},403)
 await post('event',{rev:0,entry},400)
 await post('reset',{mode:'real',rev:0},403)
 assert.equal((await post('state',{mode:'real'})).state.events.length,0)
 await stop();await start()
 await post('login',{login:'leitor',password})
 assert.equal((await post('state')).state.events.length,1)
 await post('event',{rev:2,entry},403)
 await post('logout')
 await post('state',{},401)
})
