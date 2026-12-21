import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,scryptSync,timingSafeEqual,createHash} from 'node:crypto'
import {mkdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {apply,migrate,empty,check,rights,clean,changes,plants,allowed,batch} from './public/core.mjs'
import * as copies from './backup.mjs'

const env=process.env,dir=env.DATA_DIR||'data'
mkdirSync(dir,{recursive:true})
const db=new DatabaseSync(dir+'/axis.db')
db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS users(login TEXT PRIMARY KEY,role TEXT,salt TEXT,hash BLOB); CREATE TABLE IF NOT EXISTS states(mode TEXT PRIMARY KEY,body TEXT); CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,login TEXT NOT NULL,expires INTEGER NOT NULL)')
const columns=db.prepare('PRAGMA table_info(users)').all().map(c=>c.name)
if(!columns.includes('active'))db.exec('ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1')
if(!columns.includes('plants'))db.exec("ALTER TABLE users ADD COLUMN plants TEXT NOT NULL DEFAULT '[]'")
function secret(password){
 check(typeof password==='string'&&password.length>=12&&password.length<=128,'Use de 12 a 128 caracteres')
 const salt=randomBytes(16).toString('hex')
 return [salt,scryptSync(password,salt,64)]
}
const listOf=v=>{check(Array.isArray(v)&&v.every(x=>Object.hasOwn(plants,x)),'Usina inválida');return JSON.stringify([...new Set(v)].sort())}
function save(login,b,creating){
 check(/^[a-z0-9_.-]{3,40}$/.test(login)&&Object.hasOwn(rights,b.role),'Usuário ou perfil inválido')
 const list=listOf(b.plants||[]),active=b.active===false?0:1
 if(creating){
  check(db.prepare('INSERT OR IGNORE INTO users(login,role,salt,hash,active,plants) VALUES(?,?,?,?,?,?)').run(login,b.role,...secret(b.password),active,list).changes,'Usuário existente')
  return
 }
 const cur=db.prepare('SELECT role,active FROM users WHERE login=?').get(login)
 if(cur.role==='admin'&&cur.active&&(b.role!=='admin'||!active))check(db.prepare("SELECT COUNT(*) n FROM users WHERE role='admin' AND active=1").get().n>1,'Mantenha ao menos um administrador ativo')
 const pass=b.password?secret(b.password):null
 db.prepare('UPDATE users SET role=?,active=?,plants=? WHERE login=?').run(b.role,active,list,login)
 if(pass)db.prepare('UPDATE users SET salt=?,hash=? WHERE login=?').run(...pass,login)
 if(b.password||!active)sessions.dropUser(login)
}
// Sessões gravadas no SQLite (sobrevivem a reinício e redeploy). Guarda só o hash do token,
// para que um backup baixado não contenha sessões utilizáveis.
const digest=t=>createHash('sha256').update(String(t)).digest('hex')
const sessions={
 add(token,login,expires){db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),login,expires)},
 get:token=>token?db.prepare('SELECT login,expires FROM sessions WHERE id=?').get(digest(token)):undefined,
 drop(token){if(token)db.prepare('DELETE FROM sessions WHERE id=?').run(digest(token))},
 dropUser(login,keep){db.prepare('DELETE FROM sessions WHERE login=? AND id<>?').run(login,keep?digest(keep):'')},
 clear(){db.exec('DELETE FROM sessions')}
}
const attempts=new Map()
if(!db.prepare('SELECT 1 FROM users').get())save('admin',{role:'admin',password:env.ADMIN_PASSWORD},true)
// Backup automático no volume de dados: BACKUP_HOURS=0 desliga; BACKUP_KEEP cópias de cada tipo.
const every=Number(env.BACKUP_HOURS??24)*3600000,keep=Math.max(1,Math.floor(+(env.BACKUP_KEEP||14))||14)
async function auto(){
 try{
  const last=copies.list(dir).find(b=>b.kind==='auto')
  if(!last||Date.now()-Date.parse(last.date)>=every-60000)console.log('Backup automático: '+(await copies.save(db,dir,'auto',keep)).name)
 }catch(err){console.error('Falha no backup automático: '+err.message)}
}
if(every>0){setTimeout(auto,10000).unref();setInterval(auto,Math.min(every,3600000)).unref()}
const files={'/':'index.html','/app.mjs':'app.mjs','/usinas.mjs':'usinas.mjs','/core.mjs':'core.mjs','/planilha.mjs':'planilha.mjs','/relatorios.mjs':'relatorios.mjs','/style.css':'style.css','/marca/logo-claro.png':'marca/logo-claro.png','/marca/favicon-32.png':'marca/favicon-32.png','/marca/apple-touch-icon.png':'marca/apple-touch-icon.png','/favicon.ico':'marca/favicon-32.png'}
const types={html:'text/html; charset=utf-8',mjs:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',png:'image/png'}
const api=createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
 function send(status,obj){res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(obj))}
 try{
  const url=req.url
  if(req.method==='GET'&&Object.hasOwn(files,url)){
   const file=files[url]
   res.writeHead(200,{'Content-Type':types[file.split('.').pop()]})
   return res.end(readFileSync('public/'+file))
  }
  if(url==='/health')return send(200,{ok:true})
  const binary=url==='/restore'&&req.headers['content-type']==='application/octet-stream'
  if(req.method!=='POST'||!binary&&req.headers['content-type']!=='application/json'||req.headers['x-axis']!=='1')return send(404,{})
  const chunks=[]
  let size=0
  for await(const chunk of req){size+=chunk.length;check(size<(binary?5e8:2e6),'Arquivo grande demais');chunks.push(chunk)}
  const raw=Buffer.concat(chunks),b=binary?{}:JSON.parse(raw.toString('utf8'))
  const token=req.headers.cookie?.match(/(?:^|; )axis=([a-f0-9]+)/)?.[1]
  if(url==='/login'){
   const key=(env.TRUST_PROXY==='1'&&String(req.headers['x-forwarded-for']||'').split(',').pop().trim())||req.socket.remoteAddress,now=Date.now()
   const recent=(attempts.get(key)||[]).filter(t=>now-t<60000)
   if(recent.length>=15)return send(429,{error:'Aguarde um minuto'})
   attempts.set(key,[...recent,now])
   const u=db.prepare('SELECT * FROM users WHERE login=?').get(clean(b.login))
   const hash=scryptSync(String(b.password).slice(0,128),u?.salt||'invalid',64)
   check(u&&timingSafeEqual(hash,u.hash),'Usuário ou senha inválidos')
   check(u.active,'Usuário desativado')
   const id=randomBytes(32).toString('hex')
   sessions.add(id,u.login,now+43200000)
   res.setHeader('Set-Cookie','axis='+id+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200'+(env.SECURE==='1'?'; Secure':''))
   return send(200,{})
  }
  const session=sessions.get(token)
  const row=session&&Date.now()<=session.expires&&db.prepare('SELECT * FROM users WHERE login=? AND active=1').get(session.login)
  if(!row){sessions.drop(token);return send(401,{error:'Entre novamente'})}
  const u={login:row.login,role:row.role,plants:JSON.parse(row.plants)}
  if(url==='/logout'){sessions.drop(token);return send(200,{})}
  if(url==='/password'){
   check(timingSafeEqual(scryptSync(String(b.old).slice(0,128),row.salt,64),row.hash),'Senha atual incorreta')
   db.prepare('UPDATE users SET salt=?,hash=? WHERE login=?').run(...secret(b.password),u.login)
   sessions.dropUser(u.login,token)
   return send(200,{})
  }
  const admin=u.role==='admin'
  if(['/backups','/backup','/restore'].includes(url)){
   if(!admin)return send(403,{error:'Acesso negado'})
   if(url==='/backups')return send(200,{backups:copies.list(dir),hours:every/3600000,keep})
   if(url==='/restore'){
    const data=copies.inspect(raw,dir)
    const safety=await copies.save(db,dir,'restauracao',keep)
    copies.restore(db,data)
    sessions.clear()
    console.log('Base restaurada por '+u.login+'; cópia anterior em '+safety.name)
    return send(200,{safety:safety.name})
   }
   let name=b.name
   if(name)check(copies.valid(name)&&copies.list(dir).some(x=>x.name===name),'Backup não encontrado')
   else name=(await copies.save(db,dir,'manual',keep)).name
   res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="'+name+'"'})
   return res.end(readFileSync(join(copies.folder(dir),name)))
  }
  const mode=b.mode
  check(['sim','real'].includes(mode),'Ambiente inválido')
  let state=JSON.parse(db.prepare('SELECT body FROM states WHERE mode=?').get(mode)?.body||'null')||empty()
  if(url==='/user'&&admin){
   const login=clean(b.login).toLowerCase()
   save(login,b,!db.prepare('SELECT 1 FROM users WHERE login=?').get(login))
  }else if(url!=='/state'){
   // Turnos, tickets, usinas e demais lançamentos valem sobre o saldo atual: o núcleo revalida
   // documento repetido, material fechado e estorno duplo, então dois acessos podem gravar no mesmo minuto.
   // Só as ações da simulação, que reescrevem a série, exigem a revisão que o usuário viu.
   if(!['/event','/batch'].includes(url))check(b.rev===state.rev,'Dados atualizados em outro acesso. Recarregue a página.')
   if(url==='/event'&&rights[u.role].includes(b.entry.type)){
    if(b.entry.type==='mix')check(allowed(u,state.recipes[b.entry.recipe]),'Traço de outra usina')
    apply(state,b.entry,u.login)
   }else if(url==='/batch'&&rights[u.role].includes('scale'))batch(state,b.entries,u.login)
   else if(admin&&mode==='sim'&&['/import','/reset','/undo','/adjust'].includes(url)){
    const rev=state.rev
    if(url==='/adjust'){
     const e=state.events.find(x=>x.id===b.id)
     check(e&&['scale','mix','buy','survey'].includes(e.type)&&!e.reversedBy,'Selecione uma quantidade')
     const qty=Number(b.qty)
     check(b.qty!==''&&Number.isFinite(qty)&&qty<=1e8&&(qty>0||qty===0&&e.type==='survey'))
     check(!state.events.some(x=>x.type==='survey'&&x.date>e.date&&Object.hasOwn(e.delta,x.i)),'Há fechamento posterior. Reimporte o cenário ajustado.')
     if(e.type==='survey'){
      e.delta[e.i]=+(e.delta[e.i]+(qty-e.volume)*e.density).toFixed(6)
      e.volume=qty
     }else if(e.type==='mix'){
      e.qty=qty
      e.delta=changes(state.recipes.find(r=>r.name===e.recipe),qty)
     }else e.delta[e.i]=qty*(e.type==='scale'?-1:1)
     e.adjustedBy=u.login
    }else if(url==='/undo'){
     const events=state.events
     check(events.length&& !['config','survey','recipe'].includes(events.at(-1).type),'Último registro não pode ser desfeito. Reinicie a simulação.')
     const last=events.pop()
     if(last.type==='reversal')delete events.find(x=>x.id===last.target).reversedBy
    }else state=url==='/import'?migrate(b.data,u.login):empty()
    state.rev=Math.max(rev,state.rev)+1
   }else return send(403,{error:'Acesso negado'})
   db.prepare('INSERT OR REPLACE INTO states VALUES(?,?)').run(mode,JSON.stringify(state))
  }
  send(200,{state,user:u,users:admin?db.prepare('SELECT login,role,active,plants FROM users ORDER BY login').all().map(x=>({...x,plants:JSON.parse(x.plants)})):[]})
 }catch(err){send(400,{error:err.constructor===Error&&!err.code?err.message:'Revise os dados enviados'})}
})
api.listen(+(env.PORT||3000),env.HOST||'127.0.0.1',()=>console.log('AXIS iniciado na porta '+api.address().port))
