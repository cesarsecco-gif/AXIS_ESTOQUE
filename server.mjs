import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto'
import {mkdirSync,readFileSync} from 'node:fs'
import {apply,migrate,empty,check,rights,clean,changes} from './public/core.mjs'

const env=process.env,dir=env.DATA_DIR||'data'
mkdirSync(dir,{recursive:true})
const db=new DatabaseSync(dir+'/axis.db')
db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS users(login TEXT PRIMARY KEY,role TEXT,salt TEXT,hash BLOB); CREATE TABLE IF NOT EXISTS states(mode TEXT PRIMARY KEY,body TEXT)')
function add(login,password,role){
 check(/^[a-z0-9_.-]{3,40}$/.test(login)&&Object.hasOwn(rights,role),'Usuário ou perfil inválido')
 check(typeof password==='string'&&password.length>=12&&password.length<=128,'Use de 12 a 128 caracteres')
 const salt=randomBytes(16).toString('hex')
 check(db.prepare('INSERT OR IGNORE INTO users VALUES(?,?,?,?)').run(login,role,salt,scryptSync(password,salt,64)).changes,'Usuário existente')
}
if(!db.prepare('SELECT 1 FROM users').get())add('admin',env.ADMIN_PASSWORD,'admin')
const sessions=new Map(),attempts=new Map()
const files={'/':'index.html','/app.mjs':'app.mjs','/core.mjs':'core.mjs','/style.css':'style.css'}
const types={html:'text/html',mjs:'text/javascript',css:'text/css'}
const api=createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
 function send(status,obj){res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(obj))}
 try{
  const url=req.url
  if(req.method==='GET'&&Object.hasOwn(files,url)){
   const file=files[url]
   res.writeHead(200,{'Content-Type':types[file.split('.').pop()]+'; charset=utf-8'})
   return res.end(readFileSync('public/'+file))
  }
  if(url==='/health')return send(200,{ok:true})
  if(req.method!=='POST'||req.headers['content-type']!=='application/json'||req.headers['x-axis']!=='1')return send(404,{})
  let raw=''
  req.setEncoding('utf8')
  for await(const chunk of req){raw+=chunk;check(raw.length<2e6,'Arquivo grande demais')}
  const b=JSON.parse(raw)
  const token=req.headers.cookie?.match(/(?:^|; )axis=([a-f0-9]+)/)?.[1]
  if(url==='/login'){
   const key=req.socket.remoteAddress,now=Date.now()
   const recent=(attempts.get(key)||[]).filter(t=>now-t<60000)
   if(recent.length>=15)return send(429,{error:'Aguarde um minuto'})
   attempts.set(key,[...recent,now])
   const u=db.prepare('SELECT * FROM users WHERE login=?').get(clean(b.login))
   const hash=scryptSync(String(b.password).slice(0,128),u?.salt||'invalid',64)
   check(u&&timingSafeEqual(hash,u.hash),'Usuário ou senha inválidos')
   const id=randomBytes(32).toString('hex')
   sessions.set(id,{login:u.login,role:u.role,expires:now+43200000})
   res.setHeader('Set-Cookie','axis='+id+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200'+(env.SECURE==='1'?'; Secure':''))
   return send(200,{})
  }
  const u=sessions.get(token)
  if(!u||Date.now()>u.expires)return send(401,{error:'Entre novamente'})
  if(url==='/logout'){sessions.delete(token);return send(200,{})}
  const admin=u.role==='admin'
  const mode=b.mode
  check(['sim','real'].includes(mode),'Ambiente inválido')
  let state=JSON.parse(db.prepare('SELECT body FROM states WHERE mode=?').get(mode)?.body||'null')||empty()
  if(url==='/user'&&admin)add(clean(b.login),b.password,b.role)
  else if(url!=='/state'){
   check(b.rev===state.rev,'Dados atualizados em outro acesso. Recarregue a página.')
   if(url==='/event'&&rights[u.role].includes(b.entry.type))apply(state,b.entry,u.login)
   else if(admin&&mode==='sim'&&['/import','/reset','/undo','/adjust'].includes(url)){
    const rev=state.rev
    if(url==='/adjust'){
     const e=state.events.find(x=>x.id===b.id)
     check(e&&['scale','mix','buy','survey'].includes(e.type),'Selecione uma quantidade')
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
     events.pop()
    }else state=url==='/import'?migrate(b.data,u.login):empty()
    state.rev=Math.max(rev,state.rev)+1
   }else return send(403,{error:'Acesso negado'})
   db.prepare('INSERT OR REPLACE INTO states VALUES(?,?)').run(mode,JSON.stringify(state))
  }
  send(200,{state,user:u,users:admin?db.prepare('SELECT login,role FROM users').all():[]})
 }catch(err){send(400,{error:err.constructor===Error&&!err.code?err.message:'Revise os dados enviados'})}
})
api.listen(+(env.PORT||3000),env.HOST||'127.0.0.1',()=>console.log('AXIS iniciado na porta '+api.address().port))
