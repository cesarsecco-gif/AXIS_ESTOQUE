// Leitura e escrita de planilhas .xlsx sem dependências, e conferência da importação da balança.
import {apply,today,round} from './core.mjs'

const u16=(b,o)=>b[o]|b[o+1]<<8
const u32=(b,o)=>(b[o]|b[o+1]<<8|b[o+2]<<16|b[o+3]<<24)>>>0
async function inflate(bytes){
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
 return new Uint8Array(await new Response(stream).arrayBuffer())
}
export async function unzip(buf){
 const b=new Uint8Array(buf),files={}
 let end=-1
 for(let o=b.length-22;o>=Math.max(0,b.length-65557);o--)if(u32(b,o)===0x06054b50){end=o;break}
 if(end<0)throw Error('Arquivo não é .xlsx válido')
 let o=u32(b,end+16)
 const count=u16(b,end+10),dec=new TextDecoder()
 for(let n=0;n<count;n++){
  if(u32(b,o)!==0x02014b50)throw Error('Arquivo .xlsx corrompido')
  const method=u16(b,o+10),size=u32(b,o+20),nl=u16(b,o+28),el=u16(b,o+30),cl=u16(b,o+32),local=u32(b,o+42)
  const name=dec.decode(b.subarray(o+46,o+46+nl))
  const start=local+30+u16(b,local+26)+u16(b,local+28),data=b.subarray(start,start+size)
  if(method===0||method===8)files[name]=method===8?await inflate(data):data
  o+=46+nl+el+cl
 }
 return files
}
const entities={lt:'<',gt:'>',amp:'&',quot:'"',apos:"'"}
const decode=v=>v.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi,(m,k)=>k[0]==='#'?String.fromCodePoint(k[1]==='x'||k[1]==='X'?parseInt(k.slice(2),16):+k.slice(1)):entities[k]??m)
const texts=x=>[...x.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m=>decode(m[1])).join('')
function column(ref){
 let n=0
 for(const c of ref.replace(/\d+/g,''))n=n*26+c.charCodeAt(0)-64
 return n-1
}
export async function readXlsx(buf){
 const files=await unzip(buf),dec=new TextDecoder()
 const text=name=>files[name]?dec.decode(files[name]):''
 const shared=[...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m=>texts(m[1].replace(/<rPh[\s\S]*?<\/rPh>/g,'')))
 let sheet='xl/worksheets/sheet1.xml'
 const first=/<sheet\b[^>]*\br:id="([^"]+)"/.exec(text('xl/workbook.xml'))?.[1]
 const target=first&&new RegExp('<Relationship\\b[^>]*Id="'+first+'"[^>]*Target="([^"]+)"').exec(text('xl/_rels/workbook.xml.rels'))?.[1]
 if(target)sheet=target.startsWith('/')?target.slice(1):'xl/'+target.replace(/^\.\//,'')
 if(!files[sheet])sheet=Object.keys(files).filter(k=>/^xl\/worksheets\/[^/]+\.xml$/.test(k)).sort()[0]
 if(!sheet)throw Error('Planilha sem abas')
 const rows=[]
 for(const r of text(sheet).matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)){
  const index=+(/\br="(\d+)"/.exec(r[1])?.[1]||rows.length+1)-1,row=[]
  for(const c of (r[2]||'').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
   const ref=/\br="([A-Z]+\d+)"/.exec(c[1])?.[1],t=/\bt="(\w+)"/.exec(c[1])?.[1],body=c[2]||''
   const v=/<v>([\s\S]*?)<\/v>/.exec(body)?.[1]
   let value=''
   if(t==='s')value=shared[+v]??''
   else if(t==='inlineStr')value=texts(body)
   else if(t==='str'||t==='e')value=decode(v??'')
   else if(t==='b')value=v==='1'
   else if(v!==undefined)value=+v
   row[ref?column(ref):row.length]=value
  }
  rows[index]=Array.from(row,x=>x??'')
 }
 return Array.from(rows,x=>x??[])
}
export function readCsv(text){
 text=text.replace(/^\ufeff/,'')
 const head=text.split(/\r?\n/,1)[0],sep=(head.match(/;/g)||[]).length>=(head.match(/,/g)||[]).length?';':','
 const rows=[[]]
 let cell='',quoted=false
 for(let i=0;i<text.length;i++){
  const c=text[i]
  if(quoted){if(c==='"'&&text[i+1]==='"'){cell+='"';i++}else if(c==='"')quoted=false;else cell+=c}
  else if(c==='"')quoted=true
  else if(c===sep){rows.at(-1).push(cell);cell=''}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;rows.at(-1).push(cell);cell='';rows.push([])}
  else cell+=c
 }
 rows.at(-1).push(cell)
 return rows.filter(r=>r.some(x=>x.trim()))
}
let table
function crc32(b){
 if(!table)table=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^n>>>1:n>>>1;return n>>>0})
 let c=0xffffffff
 for(const x of b)c=table[(c^x)&255]^c>>>8
 return (c^0xffffffff)>>>0
}
function zip(entries){
 const enc=new TextEncoder(),parts=[],central=[]
 let offset=0
 for(const [name,content] of entries){
  const n=enc.encode(name),data=enc.encode(content),crc=crc32(data)
  const head=new DataView(new ArrayBuffer(30))
  head.setUint32(0,0x04034b50,true);head.setUint16(4,20,true);head.setUint16(6,0x0800,true)
  head.setUint32(14,crc,true);head.setUint32(18,data.length,true);head.setUint32(22,data.length,true);head.setUint16(26,n.length,true)
  const dir=new DataView(new ArrayBuffer(46))
  dir.setUint32(0,0x02014b50,true);dir.setUint16(4,20,true);dir.setUint16(6,20,true);dir.setUint16(8,0x0800,true)
  dir.setUint32(16,crc,true);dir.setUint32(20,data.length,true);dir.setUint32(24,data.length,true);dir.setUint16(28,n.length,true);dir.setUint32(42,offset,true)
  parts.push(new Uint8Array(head.buffer),n,data);central.push(new Uint8Array(dir.buffer),n)
  offset+=30+n.length+data.length
 }
 const size=central.reduce((a,x)=>a+x.length,0),end=new DataView(new ArrayBuffer(22))
 end.setUint32(0,0x06054b50,true);end.setUint16(8,entries.length,true);end.setUint16(10,entries.length,true)
 end.setUint32(12,size,true);end.setUint32(16,offset,true)
 const all=[...parts,...central,new Uint8Array(end.buffer)],out=new Uint8Array(offset+size+22)
 let o=0
 for(const p of all){out.set(p,o);o+=p.length}
 return out
}
const xml=v=>String(v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'')
const letters=n=>{let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s}
export function writeXlsx(rows,name='Planilha'){
 const body=rows.map((r,y)=>`<row r="${y+1}">${r.map((v,x)=>{
  const ref=letters(x)+(y+1),style=y===0?' s="1"':''
  return typeof v==='number'&&Number.isFinite(v)?`<c r="${ref}"${style}><v>${v}</v></c>`:`<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${xml(v??'')}</t></is></c>`
 }).join('')}</row>`).join('')
 const ns='http://schemas.openxmlformats.org/'
 return zip([
  ['[Content_Types].xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
  ['_rels/.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${ns}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
  ['xl/workbook.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${ns}spreadsheetml/2006/main" xmlns:r="${ns}officeDocument/2006/relationships"><sheets><sheet name="${xml(name.slice(0,31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
  ['xl/_rels/workbook.xml.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${ns}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${ns}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
  ['xl/styles.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${ns}spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
  ['xl/worksheets/sheet1.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${ns}spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>${body}</sheetData></worksheet>`]
 ])
}

// Importação do relatório da balança
const fields={
 date:/^DATA|EMISSAO|^DIA$/,
 doc:/TICKET|PESAGEM|^N[O°º]?\.? ?(DO )?TICKET|^NUMERO$|^N[O°º]?$/,
 material:/MATERIAL|PRODUTO/,
 plate:/PLACA/,
 dest:/DESTINO|FRENTE|OBRA|CLIENTE|LOCAL/,
 gross:/BRUTO/,
 tare:/TARA/,
 net:/LIQUID/
}
const norm=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toUpperCase()
const key=v=>typeof v==='string'?norm(v).replace(/[^A-Z0-9/ ]/g,'').replace(/\s+/g,' ').trim():''
export function header(rows){
 for(let y=0;y<Math.min(rows.length,30);y++){
  const cols={},names=rows[y].map(key)
  for(const [f,re] of Object.entries(fields)){const x=names.findIndex(n=>n&&re.test(n));if(x>=0)cols[f]=x}
  if(cols.doc!==undefined&&cols.material!==undefined&&(cols.net!==undefined||cols.gross!==undefined&&cols.tare!==undefined))return {y,cols}
 }
 throw Error('Cabeçalho não encontrado. A planilha precisa das colunas Ticket, Material e Líquido (ou Bruto e Tara).')
}
export function dateOf(v){
 if(typeof v==='number'&&v>20000&&v<80000)return new Date(Date.UTC(1899,11,30)+Math.floor(v)*864e5).toISOString().slice(0,10)
 const s=String(v??'').trim()
 let m=/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/.exec(s)
 if(m)return (m[3].length===2?'20'+m[3]:m[3])+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0')
 m=/^(\d{4})-(\d\d)-(\d\d)/.exec(s)
 return m?m[0]:''
}
export function numOf(v){
 if(typeof v==='number')return v
 let s=String(v??'').trim().replace(/\s|t$|kg$/gi,'')
 if(/,\d+$/.test(s))s=s.replace(/\./g,'').replace(',','.')
 else if(/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'')
 return s===''?NaN:+s
}
const flat=v=>norm(v).replace(/[^A-Z0-9]/g,'')
export function scaleRows(rows,state,unit='auto'){
 const {y,cols}=header(rows)
 const get=(r,f)=>cols[f]===undefined?'':r[cols[f]]
 const lines=rows.slice(y+1).map((r,n)=>({r,line:y+n+2})).filter(({r})=>String(get(r,'doc')??'').trim()||String(get(r,'material')??'').trim()&&String(get(r,'date')??'').trim())
 const net=r=>{const v=numOf(get(r,'net'));return Number.isFinite(v)?v:numOf(get(r,'gross'))-numOf(get(r,'tare'))}
 if(unit==='auto'){
  const values=lines.map(({r})=>net(r)).filter(v=>v>0).sort((a,b)=>a-b)
  unit=values.length&&values[values.length>>1]>=100?'kg':'t'
 }
 const k=unit==='kg'?1000:1
 const mats=state.materials.map(m=>flat(m.name)),mixes=state.recipes.map(r=>flat(r.name))
 const sim=structuredClone(state)
 return {unit,cols,rows:lines.map(({r,line})=>{
  const errors=[],raw=get(r,'material'),name=flat(raw)
  const entry={line,date:dateOf(get(r,'date')),doc:String(get(r,'doc')??'').trim(),i:mats.indexOf(name),plate:String(get(r,'plate')??'').trim(),note:String(get(r,'dest')??'').trim()||'Importado da balança',qty:round(net(r)/k)}
  const gross=numOf(get(r,'gross')),tare=numOf(get(r,'tare'))
  if(Number.isFinite(gross))entry.gross=round(gross/k)
  if(Number.isFinite(tare))entry.tare=round(tare/k)
  entry.material=String(raw??'')
  if(!entry.date)errors.push('Data inválida')
  else if(entry.date>today())errors.push('Data futura')
  if(!entry.doc)errors.push('Sem ticket')
  if(entry.i<0)errors.push(name&&mixes.some(x=>x&&(x.startsWith(name)||name.startsWith(x)))?'Usinado: lance em Usinas':'Material não cadastrado')
  if(!(entry.qty>0))errors.push('Peso líquido inválido')
  if(!errors.length){
   try{apply(sim,{...entry,type:'scale'},'importacao')}
   catch(err){errors.push(err.message==='Documento já registrado'?'Ticket repetido':err.message)}
  }
  return {entry,errors}
 })}
}
