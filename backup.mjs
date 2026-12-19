import {backup, DatabaseSync} from 'node:sqlite'
const dir=process.env.DATA_DIR||'data'
const db=new DatabaseSync(dir+'/axis.db',{readOnly:true})
const path=dir+'/backup-'+Date.now()+'.db'
await backup(db,path)
db.close()
console.log(path)
