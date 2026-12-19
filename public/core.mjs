export const kinds={scale:'Balança',mix:'Usinas',buy:'Insumos',shift:'Turno da britagem',load:'Conchadas',survey:'Inventário',config:'Parâmetros',recipe:'Novo traço'}
export const rights={admin:Object.keys(kinds),campo:['shift','load'],balanca:['scale'],usina:['mix'],consulta:[]}
export function check(ok,msg='Revise os campos'){if(!ok)throw Error(msg)}
export function clean(v){
 check(typeof v==='string'&&v.trim().length>0&&v.length<=120,'Texto obrigatório ou muito longo')
 return v.trim()
}
function num(v,min=0,max=1e8){
 check((typeof v==='number'||typeof v==='string'&&v.trim())&&Number.isFinite(+v)&&+v>=min&&+v<=max,'Quantidade inválida')
 return +v
}
export function empty(){
 return {materials:['Rachão','Brita 2','Brita 1','Brita 0','Pedrisco','Pó de pedra','Areia','Cimento','CAP 50/70','CAP 70/85'].map((name,i)=>({name,made:i<6})),recipes:[],events:[],rev:0}
}
export const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date())
export const round=x=>Math.round(x*1e6)/1e6
export const canonical=v=>clean(v).normalize('NFD').replace(/\p{M}/gu,'').toUpperCase().replace(/\s+/g,' ')
export function summary(s,i){
 let balance=0,produced=0,last=null
 for(const e of s.events){
  const q=e.delta[i]||0
  balance=round(balance+q)
  if(e.type==='shift')produced+=q
  if(e.type==='survey'&&e.i===i)last=e
 }
 return {balance,produced,last}
}
export function changes(recipe,qty){
 return Object.fromEntries(Object.entries(recipe.kg).map(([i,n])=>[i,-round(n*qty/1000)]))
}
export function apply(s,b,user){
 const {type,date}=b
 check(Object.hasOwn(kinds,type),'Operação inválida')
 check(/^\d{4}-\d\d-\d\d$/.test(date)&&new Date(date).toISOString().slice(0,10)===date&&date<=today(),'Confira a data')
 const e={type,date,user,delta:{},at:new Date().toISOString(),id:s.rev+1}
 const mat=s.materials,events=s.events
 const positive=v=>num(v,0.000001)
 if(!['shift','mix','recipe'].includes(type)){
  e.i=num(b.i,0,mat.length-1)
  check(Number.isInteger(e.i))
 }
 const m=mat[e.i]
 if(['scale','buy','mix','load','shift'].includes(type)){
  e.doc=canonical(b.doc)
  check(!events.some(x=>x.doc===e.doc&&(x.type===type||(type==='mix'&&x.type==='scale')||(type==='scale'&&x.type==='mix'))),'Documento já registrado')
 }
 if(type==='config'){
  const data={density:positive(b.density),goal:num(b.goal),rate:m.made?num(b.rate):0}
  Object.assign(m,data)
  Object.assign(e,data)
 }else if(type==='recipe'){
  const name=clean(b.name).replace(/\s+/g,' ')
  check(!s.recipes.some(r=>canonical(r.name)===canonical(name)),'Use outro nome ou versão')
  check(['t','m³'].includes(b.unit))
  const kg={}
  mat.forEach((_,i)=>{if(b.kg[i])kg[i]=num(b.kg[i],0.000001,10000)})
  check(Object.keys(kg).length,'Informe pelo menos uma dosagem')
  s.recipes.push({name,unit:b.unit,kg})
  e.note=name
 }else if(type==='shift'){
  e.start=num(b.start);e.end=num(b.end);e.stop=num(b.stop,0,1440)
  e.hours=round(e.end-e.start-e.stop/60)
  check(e.hours>0&&e.end-e.start<=24,'Confira horímetro e paradas')
  e.note=clean(b.note)
  mat.forEach((x,i)=>{if(x.made&&x.rate)e.delta[i]=round(x.rate*e.hours)})
  check(Object.keys(e.delta).length,'Cadastre as taxas em Parâmetros')
 }else if(type==='mix'){
  const r=s.recipes[num(b.recipe,0,s.recipes.length-1)]
  check(r,'Cadastre o traço')
  e.qty=positive(b.qty);e.recipe=r.name;e.note=clean(b.note)
  e.delta=changes(r,e.qty)
 }else if(type==='survey'){
  e.volume=num(b.volume);e.density=positive(b.density)
  e.note=clean(b.note)
  check(!events.some(x=>Object.hasOwn(x.delta,e.i)&&x.date>=date&& (x.type==='survey'||x.date>date)),'Já existe medição ou movimento posterior')
  e.delta[e.i]=round(e.volume*e.density-summary(s,e.i).balance)
  m.density=e.density
 }else if(type==='load'){
  e.count=num(b.count,1,999);check(Number.isInteger(e.count))
  e.note=clean(b.note)
 }else{
  check(type!=='buy'||!m.made,'Selecione insumo comprado')
  e.note=clean(b.note);e.delta[e.i]=positive(b.qty)*(type==='buy'?1:-1)
 }
 if(['scale','load'].includes(type))check(!events.some(x=>['scale','load'].includes(x.type)&&x.doc===e.doc&&x.i!==e.i),'Material diferente no ticket')
 for(const i of Object.keys(e.delta)){
  check(!events.some(x=>x.type==='survey'&&x.i===+i&&x.date>=date),'Material fechado até esta data')
 }
 events.push(e);s.rev++
 return e
}
export function migrate(data,user){
 const s=empty()
 check(data.materials.length===7&&data.recipes.length>0,'Arquivo incompatível')
 data.materials.forEach((m,i)=>Object.assign(s.materials[i],{density:num(m.density,0.01),goal:num(m.goal)}))
 for(const r of data.recipes)apply(s,{...r,type:'recipe',date:today()},user)
 for(const b of data.events){
  check(['survey','mix','scale'].includes(b.type))
  apply(s,b,user)
 }
 return s
}
