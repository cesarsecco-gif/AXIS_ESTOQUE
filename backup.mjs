// Cópias da base SQLite. Usado pelo servidor (backup automático, download e restauração)
// e pela linha de comando: `node backup.mjs` grava uma cópia em DATA_DIR/backups e imprime o caminho.
import {backup,DatabaseSync} from 'node:sqlite'
import {mkdirSync,readdirSync,statSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

export const kinds={reset:'Antes de zerar a base',auto:'Automático',manual:'Manual',restauracao:'Antes da restauração'}
export const valid=name=>/^axis-(auto|manual|reset|restauracao)-\d{8}-\d{6}\d{3}Z\.db$/.test(name)
const stamp=()=>new Date().toISOString().replace(/[-:T.]/g,'').replace(/^(\d{8})(\d{9})Z$/,'$1-$2Z')
export const folder=dir=>join(dir,'backups')

// Lista as cópias, da mais nova para a mais antiga.
export function list(dir){
 let names=[]
 try{names=readdirSync(folder(dir))}catch{return []}
 return names.filter(valid).map(name=>{
  const s=statSync(join(folder(dir),name))
  return {name,kind:name.split('-')[1],size:s.size,date:s.mtime.toISOString()}
 }).sort((a,b)=>b.name.slice(-22).localeCompare(a.name.slice(-22)))
}

// Mantém as `keep` cópias mais novas de cada tipo.
export function prune(dir,keep){
 const seen={}
 for(const b of list(dir))if((seen[b.kind]=(seen[b.kind]||0)+1)>keep)rmSync(join(folder(dir),b.name),{force:true})
}

// Grava uma cópia consistente (API de backup do SQLite, funciona com a base em uso).
export async function save(db,dir,kind='manual',keep=14){
 mkdirSync(folder(dir),{recursive:true})
 let name='axis-'+kind+'-'+stamp()+'.db'
 while(list(dir).some(b=>b.name===name))name='axis-'+kind+'-'+stamp()+'.db'
 const path=join(folder(dir),name)
 await backup(db,path)
 prune(dir,keep)
 return {name,path}
}

// Confere um arquivo enviado para restauração e o deixa no formato da versão atual.
// Devolve as linhas a copiar; não toca na base em uso.
export function inspect(bytes,dir){
 const tmp=join(folder(dir),'envio-'+process.pid+'-'+Date.now()+'.tmp')
 mkdirSync(folder(dir),{recursive:true})
 writeFileSync(tmp,bytes)
 let up
 try{
  if(bytes.subarray(0,16).toString('latin1')!=='SQLite format 3\0')throw Error('O arquivo não é um backup do Axis Estoque')
  up=new DatabaseSync(tmp)
  if(up.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Backup corrompido')
  const tables=up.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(t=>t.name)
  if(!tables.includes('users')||!tables.includes('states'))throw Error('O arquivo não é um backup do Axis Estoque')
  const cols=up.prepare('PRAGMA table_info(users)').all().map(c=>c.name)
  for(const c of ['login','role','salt','hash'])if(!cols.includes(c))throw Error('O arquivo não é um backup do Axis Estoque')
  const users=up.prepare('SELECT * FROM users').all().map(u=>({login:u.login,role:u.role,salt:u.salt,hash:u.hash,active:u.active??1,plants:u.plants??'[]'}))
  const states=up.prepare('SELECT mode,body FROM states').all()
  for(const s of states){
   if(!['sim','real'].includes(s.mode))throw Error('Ambiente desconhecido no backup')
   try{JSON.parse(s.body)}catch{throw Error('Backup com dados ilegíveis')}
  }
  if(!users.some(u=>u.role==='admin'&&u.active))throw Error('O backup não tem administrador ativo')
  return {users,states}
 }catch(err){
  throw err.constructor===Error&&!err.code?err:Error('O arquivo não é um backup do Axis Estoque')
 }finally{
  up?.close()
  rmSync(tmp,{force:true})
 }
}

// Substitui usuários e movimentos da base em uso numa única transação.
export function restore(db,{users,states}){
 db.exec('BEGIN IMMEDIATE')
 try{
  db.exec('DELETE FROM users; DELETE FROM states')
  const u=db.prepare('INSERT INTO users(login,role,salt,hash,active,plants) VALUES(?,?,?,?,?,?)')
  for(const x of users)u.run(x.login,x.role,x.salt,x.hash,x.active,x.plants)
  const s=db.prepare('INSERT INTO states(mode,body) VALUES(?,?)')
  for(const x of states)s.run(x.mode,x.body)
  db.exec('COMMIT')
 }catch(err){db.exec('ROLLBACK');throw err}
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const dir=process.env.DATA_DIR||'data'
 const db=new DatabaseSync(join(dir,'axis.db'),{readOnly:true})
 const {path}=await save(db,dir,'manual',+(process.env.BACKUP_KEEP||14))
 db.close()
 console.log(path)
}
