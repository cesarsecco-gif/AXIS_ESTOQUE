import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,rmSync,readdirSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {save,list,inspect} from '../backup.mjs'

test('Backup: download, lista, restauração, permissões e linha de comando',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'axis-test-')),password=randomUUID()
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'0',ADMIN_PASSWORD:password,DATA_DIR:dir,BACKUP_HOURS:'0'}})
 const [line]=await once(child.stdout,'data')
 const url='http://127.0.0.1:'+line.toString().trim().split(' ').at(-1)
 t.after(async()=>{const done=once(child,'exit');child.kill();await done;rmSync(dir,{recursive:true,force:true})})
 async function as(login,pass){
  const s={cookie:''}
  s.raw=(path,body,type='application/json')=>fetch(url+'/'+path,{method:'POST',headers:{cookie:s.cookie,'Content-Type':type,'X-Axis':'1'},body})
  s.post=async(path,b={},status=200)=>{
   const r=await s.raw(path,JSON.stringify({mode:'real',...b}))
   const data=await r.json()
   assert.equal(r.status,status,path+': '+JSON.stringify(data))
   if(r.headers.has('set-cookie'))s.cookie=r.headers.get('set-cookie').split(';')[0]
   return data
  }
  await s.post('login',{login,password:pass})
  return s
 }
 const admin=await as('admin',password)
 await admin.post('user',{login:'leitor',role:'consulta',password})
 const entry={type:'buy',date:'2025-01-01',doc:'NF-1',qty:10,i:7,note:'Teste'}
 await admin.post('event',{rev:0,entry})

 const r=await admin.raw('backup','{}')
 assert.equal(r.status,200)
 const name=/filename="([^"]+)"/.exec(r.headers.get('content-disposition'))[1]
 assert.match(name,/^axis-manual-\d{8}-\d{9}Z\.db$/)
 const copy=Buffer.from(await r.arrayBuffer())
 assert.equal(copy.subarray(0,15).toString(),'SQLite format 3')
 const listed=await admin.post('backups')
 assert.deepEqual(listed.backups.map(x=>x.name),[name])
 assert.equal(listed.hours,0)
 assert.equal((await admin.raw('backup',JSON.stringify({name}))).status,200)
 await admin.post('backup',{name:'../axis.db'},400)

 const reader=await as('leitor',password)
 await reader.post('backups',{},403)
 await reader.post('backup',{},403)
 assert.equal((await reader.raw('restore',copy,'application/octet-stream')).status,403)

 await admin.post('event',{rev:1,entry:{...entry,doc:'NF-2'}})
 await admin.post('user',{login:'novo',role:'consulta',password})
 assert.equal((await admin.raw('restore',Buffer.from('não é um banco'),'application/octet-stream')).status,400)
 const restored=await admin.raw('restore',copy,'application/octet-stream')
 assert.equal(restored.status,200)
 const {safety}=await restored.json()
 assert.match(safety,/^axis-restauracao-/)
 await admin.post('state',{},401)
 await reader.post('state',{},401)

 const again=await as('admin',password)
 const data=await again.post('state')
 assert.deepEqual(data.state.events.map(e=>e.doc),['NF-1'])
 assert.deepEqual(data.users.map(u=>u.login),['admin','leitor'])
 assert.deepEqual((await again.post('backups')).backups.map(x=>x.kind).sort(),['manual','restauracao'])

 const printed=execFileSync(process.execPath,['backup.mjs'],{env:{...process.env,DATA_DIR:dir}}).toString().trim()
 assert.ok(printed.startsWith(join(dir,'backups','axis-manual-')))
 assert.equal(readFileSync(printed).subarray(0,15).toString(),'SQLite format 3')
})

test('Backup: retenção por tipo e conferência do arquivo',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'axis-test-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const db=new DatabaseSync(join(dir,'axis.db'))
 db.exec("CREATE TABLE users(login TEXT PRIMARY KEY,role TEXT,salt TEXT,hash BLOB); CREATE TABLE states(mode TEXT PRIMARY KEY,body TEXT); INSERT INTO users VALUES('chefe','admin','s',x'00'); INSERT INTO states VALUES('real','{\"rev\":3}')")
 for(let n=0;n<4;n++)await save(db,dir,'auto',2)
 await save(db,dir,'manual',2)
 assert.deepEqual(list(dir).map(x=>x.kind).sort(),['auto','auto','manual'])
 assert.equal(readdirSync(join(dir,'backups')).length,3)
 // Base antiga, sem as colunas active e plants, ainda é aceita.
 const data=inspect(readFileSync(join(dir,'backups',list(dir)[0].name)),dir)
 assert.deepEqual(data.users.map(u=>[u.login,u.active,u.plants]),[['chefe',1,'[]']])
 db.exec("UPDATE users SET role='consulta'")
 const {path}=await save(db,dir,'manual',2)
 assert.throws(()=>inspect(readFileSync(path),dir),/administrador ativo/)
 db.close()
})
