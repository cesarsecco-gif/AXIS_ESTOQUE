export const kinds={scale:'Balança',mix:'Usinas',buy:'Insumos',shift:'Turno da britagem',load:'Conchadas',survey:'Inventário',demand:'Demanda da obra',config:'Parâmetros',recipe:'Novo traço',register:'Cadastros',reversal:'Estorno'}
export const rights={admin:Object.keys(kinds),engenharia:Object.keys(kinds),campo:['shift','load'],balanca:['scale'],usina:['mix'],consulta:[]}
export const roles={admin:'Administrador',engenharia:'Engenharia',campo:'Apontador da britagem',balanca:'Balanceiro',usina:'Operador de usina',consulta:'Consulta'}
export const plants={asfalto:'Usina de asfalto',solos:'Usina de solos',concreto:'Central de concreto',pista:'Aplicação em pista'}
export const units=['t','m³','m²']
export const reasons=['Manutenção','Falta de material','Chuva','Troca de peneira','Outro']
export const reversible=['scale','mix','buy','shift','load','survey']
// Cadastros. Os itens nunca são apagados nem reordenados (lançamentos guardam o nome); só desativados.
export const lists={fronts:'Frente / destino',equipment:'Equipamento',suppliers:'Fornecedor',materials:'Material'}
export const equipmentKinds=['Britador','Pá carregadeira','Caminhão','Outro']
export const materialKinds={made:'Agregado produzido na britagem',aggregate:'Agregado comprado',input:'Insumo comprado'}
// Que cadastro cada lançamento usa, e em que campo o nome escolhido fica gravado.
export const links={scale:['fronts','front'],mix:['fronts','front'],shift:['equipment','equip'],load:['equipment','equip'],buy:['suppliers','supplier']}
export const listsOf=s=>s.lists||{fronts:[],equipment:[],suppliers:[]}
export const activeOf=(s,list,kind)=>listsOf(s)[list].filter(x=>x.active!==false&&(!kind||x.kind===kind))
// Os 7 primeiros materiais são os agregados e a areia do cenário original; novos seguem o tipo escolhido.
export const aggregate=(m,i)=>i<7||m.kind==='made'||m.kind==='aggregate'
export function plantOf(name){
 const n=canonical(name)
 return /\bTSD\b|TRATAMENTO SUPERFICIAL/.test(n)?'pista':/CBUQ|BINDER|ASFALT|PMF|CAP/.test(n)?'asfalto':/CONC/.test(n)?'concreto':/BG|SOLO/.test(n)?'solos':''
}
export function allowed(user,recipe){
 return user.role!=='usina'||!user.plants?.length||!recipe?.plant||user.plants.includes(recipe.plant)
}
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
// Avanço da meta: o que a britagem produziu (turno) ou, no material de terceiros, o que foi recebido (compra).
export const goalFlow=m=>m.made?'shift':'buy'
export function summary(s,i){
 let balance=0,produced=0,received=0,last=null
 for(const e of s.events){
  const q=e.delta[i]||0
  balance=round(balance+q)
  if(e.type==='shift'||e.type==='reversal'&&e.of==='shift')produced=round(produced+q)
  if(e.type==='buy'||e.type==='reversal'&&e.of==='buy')received=round(received+q)
  if(e.type==='survey'&&e.i===i&&!e.reversedBy&&(!last||e.date>=last.date))last=e
 }
 return {balance,produced,received,last}
}
const addDays=(date,n)=>new Date(Date.parse(date+'T12:00:00Z')+n*864e5).toISOString().slice(0,10)
export function stockStatus(balance,days,minimum=0){
 if(balance<0)return ['bad','Saldo negativo']
 if(minimum>0&&balance<=minimum)return ['bad','Repor estoque']
 if(days===null)return ['neutral','Sem consumo']
 if(days<3)return ['bad','Crítico']
 if(days<7)return ['warn','Atenção']
 return ['ok','Normal']
}

export function week(s,ref=today()){
 const rows=Array.from({length:7},(_,i)=>({date:addDays(ref,i-6),shift:0,scale:0,mix:0}))
 const index=new Map(rows.map(row=>[row.date,row]))
 for(const e of s.events){
  const row=index.get(e.date)
  if(!row||e.reversedBy||!['shift','scale','mix'].includes(e.type))continue
  for(const q of Object.values(e.delta))row[e.type]=round(row[e.type]+Math.abs(q))
 }
 return rows
}

export function cover(s,i,ref=today(),days=14){
 const from=addDays(ref,-days)
 let out=0
 for(const e of s.events)if(e.date>from&&e.date<=ref&&(['scale','mix'].includes(e.type)||e.type==='reversal'&&['scale','mix'].includes(e.of)))out+=e.delta[i]||0
 const daily=-out/days,{balance}=summary(s,i)
 return daily>0?round(Math.max(0,balance)/daily):null
}
export function age(date,ref=today()){return Math.round((Date.parse(ref)-Date.parse(date))/864e5)}
function minutes(t){
 const m=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(t||'')
 check(m,'Confira o horário das paradas')
 return +m[1]*60+ +m[2]
}
const given=v=>v!==undefined&&v!==null&&String(v).trim()!==''
export const pileOf=mat=>p=>{
 const i=num(p.i,0,mat.length-1)
 check(Number.isInteger(i)&&mat[i].made&&mat[i].active!==false,'Escolha um agregado produzido na britagem')
 const count=num(p.count,1,9999)
 check(Number.isInteger(count),'Informe o número inteiro de conchadas')
 const r={i,count,unit:num(p.unit,0.01,50)}
 r.tons=round(count*r.unit)
 if(given(p.start)||given(p.end)){
  r.start=num(p.start);r.end=num(p.end);r.belt=round(r.end-r.start)
  check(r.belt>0&&r.belt<=24,'Confira o horímetro da correia')
 }
 return r
}
export function stopsOf(list){
 check(Array.isArray(list)&&list.length<=30,'Confira as paradas')
 return list.map(p=>{
  const from=minutes(p.from),to=minutes(p.to)
  check(reasons.includes(p.reason),'Motivo da parada inválido')
  return {from:p.from,to:p.to,reason:p.reason,min:(to-from+1440)%1440||1440}
 })
}
// Peso de cada material na quantidade do traço. Em `changes` ficam de fora os que baixam pelo ticket da balança.
export function doses(recipe,qty){
 return Object.fromEntries(Object.entries(recipe.kg).map(([i,n])=>[i,round(n*qty/1000)]))
}
export function changes(recipe,qty){
 return Object.fromEntries(Object.entries(doses(recipe,qty)).filter(([i])=>!recipe.scale?.includes(+i)).map(([i,n])=>[i,-n]))
}
// Demanda da obra. Serviço com traço é abatido pelos lançamentos de Usinas; material aplicado direto, pela Balança.
// A usinagem reduz necessidade e estoque juntos; o que falta britar ou comprar só cai com entrada de material.
export const activeDemands=s=>(s.demands||[]).filter(d=>d.active!==false)
const sameFront=(d,note)=>!d.front||canonical(note||'')===canonical(d.front)
export function demandStatus(s,to=today()){
 const needs=new Map()
 const services=activeDemands(s).map(d=>{
  const counts=e=>!e.reversedBy&&e.date>=d.from&&e.date<=to&&(d.recipe
   ?e.type==='mix'&&[d.recipe,...d.also].includes(e.recipe)
   :e.type==='scale'&&e.i===d.i&&sameFront(d,e.note))
  const amount=e=>d.recipe?e.qty:-e.delta[d.i]
  let done=0,recent=0
  for(const e of s.events)if(counts(e)){
   done=round(done+amount(e))
   if(e.date>=addDays(to,-13))recent=round(recent+amount(e))
  }
  const left=Math.max(0,round(d.qty-done))
  const kg=d.recipe?doses(s.recipes.find(r=>r.name===d.recipe),left):{[d.i]:left}
  for(const [i,q] of Object.entries(kg))needs.set(+i,round((needs.get(+i)||0)+q))
  return {...d,done,left,pace:recent/14}
 })
 const materials=[...needs].sort(([a],[b])=>a-b).map(([i,need])=>{
  const stock=round(s.events.reduce((n,e)=>e.date<=to?n+(e.delta[i]||0):n,0))
  return {i,need,stock,lack:Math.max(0,round(need-Math.max(0,stock)))}
 })
 return {services,materials}
}
export function apply(s,b,user){
 if(b.type==='reversal'){
  const t=s.events.find(x=>x.id===b.target)
  check(t,'Selecione um lançamento')
  b={...b,date:t.date}
 }
 const {type,date}=b
 check(Object.hasOwn(kinds,type),'Operação inválida')
 check(/^\d{4}-\d\d-\d\d$/.test(date)&&new Date(date).toISOString().slice(0,10)===date&&date<=today(),'Confira a data')
 const e={type,date,user,delta:{},at:new Date().toISOString(),id:s.rev+1}
 const mat=s.materials,events=s.events
 const positive=v=>num(v,0.000001)
 if(!['shift','mix','recipe','register','demand','reversal'].includes(type)){
  e.i=num(b.i,0,mat.length-1)
  check(Number.isInteger(e.i))
 }
 const m=mat[e.i]
 if(type==='register'){
  check(Object.hasOwn(lists,b.list),'Escolha o tipo de cadastro')
  const name=clean(b.name).replace(/\s+/g,' '),active=b.active!==false&&b.active!=='false'
  if(b.list==='materials'){
   const cur=mat.find(m=>canonical(m.name)===canonical(name))
   if(cur){cur.active=active;e.note=name+(active?' (reativado)':' (desativado)')}
   else{
    check(Object.hasOwn(materialKinds,b.kind),'Informe o tipo do material')
    check(mat.length<60,'Limite de materiais atingido')
    mat.push({name,made:b.kind==='made',kind:b.kind});e.note=name+' (novo)'
   }
  }else{
   s.lists=listsOf(s)
   const list=s.lists[b.list],cur=list.find(x=>canonical(x.name)===canonical(name))
   const kind=b.list==='equipment'?b.kind:undefined
   if(kind!==undefined)check(equipmentKinds.includes(kind),'Informe o tipo do equipamento')
   if(cur){cur.active=active;if(kind)cur.kind=kind;e.note=name+(active?' (atualizado)':' (desativado)')}
   else{check(list.length<500,'Limite do cadastro atingido');list.push({name,...(kind?{kind}:{}),active});e.note=name+' (novo)'}
  }
  e.list=b.list
  events.push(e);s.rev++
  return e
 }
 if(type==='demand'){
  const name=clean(b.name).replace(/\s+/g,' ')
  s.demands||=[]
  const at=s.demands.findIndex(d=>canonical(d.name)===canonical(name)),cur=s.demands[at]
  const active=b.active!==false&&b.active!=='false'
  let d
  if(b.qty===undefined){check(cur,'Cadastre a demanda');d={...cur,active}}
  else{
   d={name:cur?.name||name,qty:positive(b.qty),from:b.from,active}
   check(/^\d{4}-\d\d-\d\d$/.test(d.from)&&new Date(d.from).toISOString().slice(0,10)===d.from,'Confira a data de início')
   if(given(b.recipe)){
    const pick=n=>{const r=s.recipes[num(n,0,s.recipes.length-1)];check(r,'Escolha o traço');return r}
    const r=pick(b.recipe),also=(b.also||[]).map(pick).filter(x=>x!==r)
    check(also.every(x=>x.unit===r.unit),'Os traços do serviço devem ter a mesma unidade')
    Object.assign(d,{recipe:r.name,also:[...new Set(also.map(x=>x.name))],unit:r.unit})
   }else{
    d.i=num(b.i,0,mat.length-1);d.unit='t'
    check(Number.isInteger(d.i),'Escolha o material')
    if(given(b.front))d.front=clean(b.front)
   }
  }
  if(active)for(const x of activeDemands(s)){
   if(x===cur)continue
   check(!d.recipe||!x.recipe||![d.recipe,...d.also].some(r=>[x.recipe,...x.also].includes(r)),'O traço já está no serviço '+x.name+'. Cada traço conta em um serviço só.')
   check(d.recipe||x.recipe||d.i!==x.i||d.front&&x.front&&canonical(d.front)!==canonical(x.front),'O material já está na demanda '+x.name+'. Informe destinos diferentes.')
  }
  if(cur)s.demands[at]=d
  else{check(s.demands.length<100,'Limite de demandas atingido');s.demands.push(d)}
  e.note=d.name+(active?'':' (desativada)');e.qty=d.qty;e.unit=d.unit;e.from=d.from
  events.push(e);s.rev++
  return e
 }
 if(['scale','buy','mix','load','shift'].includes(type)){
  e.doc=canonical(b.doc)
  check(!events.some(x=>x.doc===e.doc&&!x.reversedBy&&(x.type===type||(type==='mix'&&x.type==='scale')||(type==='scale'&&x.type==='mix'))),'Documento já registrado')
 }
 if(type==='config'){
  const data={density:positive(b.density),minimum:num(b.minimum??m.minimum??0),goal:num(b.goal),rate:m.made?num(b.rate):0}
  Object.assign(m,data)
  Object.assign(e,data)
 }else if(type==='recipe'){
  const name=clean(b.name).replace(/\s+/g,' ')
  check(!s.recipes.some(r=>canonical(r.name)===canonical(name)),'Use outro nome ou versão')
  check(units.includes(b.unit),'Unidade inválida')
  const plant=b.plant||plantOf(name)
  check(Object.hasOwn(plants,plant),'Informe a usina do traço')
  const kg={}
  mat.forEach((_,i)=>{if(b.kg[i])kg[i]=num(b.kg[i],0.000001,10000)})
  check(Object.keys(kg).length,'Informe pelo menos uma dosagem')
  check(!b.weighed||plant==='pista','A baixa pela balança vale só para Aplicação em pista')
  const scale=b.weighed?Object.keys(kg).map(Number).filter(i=>aggregate(mat[i],i)):[]
  s.recipes.push({name,unit:b.unit,plant,kg,...(scale.length?{scale}:{})})
  e.note=name
 }else if(type==='shift'){
  if(b.cost!==undefined&&b.cost!==''){
   e.cost=num(b.cost)
   check(e.cost===Math.round(e.cost*100)/100,'Informe o custo em reais e centavos')
  }
  e.start=num(b.start);e.end=num(b.end)
  if(b.stops?.length){e.stops=stopsOf(b.stops);e.stop=e.stops.reduce((n,p)=>n+p.min,0)}
  else e.stop=num(b.stop||0,0,1440)
  e.hours=round(e.end-e.start-e.stop/60)
  check(e.hours>0&&e.end-e.start<=24,'Confira horímetro e paradas')
  e.note=clean(b.note)
  // Conchadas da bica: material contado no turno usa conchadas × t/concha no lugar da taxa × horas.
  if(b.piles?.length){
   check(b.piles.length<=20,'Até 20 linhas de conchadas por turno')
   e.piles=b.piles.map(pileOf(mat))
  }
  const counted=new Set((e.piles||[]).map(p=>p.i))
  mat.forEach((x,i)=>{if(x.made&&x.rate&&!counted.has(i))e.delta[i]=round(x.rate*e.hours)})
  for(const p of e.piles||[])e.delta[p.i]=round((e.delta[p.i]||0)+p.tons)
  check(Object.keys(e.delta).length,'Cadastre as taxas em Parâmetros ou informe as conchadas')
 }else if(type==='mix'){
  const r=s.recipes[num(b.recipe,0,s.recipes.length-1)]
  check(r,'Cadastre o traço')
  e.qty=positive(b.qty);e.recipe=r.name;e.note=clean(b.note)
  e.delta=changes(r,e.qty)
 }else if(type==='survey'){
  e.volume=num(b.volume);e.density=positive(b.density)
  e.note=clean(b.note)
  check(!events.some(x=>Object.hasOwn(x.delta,e.i)&&!x.reversedBy&&x.date>=date&& (x.type==='survey'||x.date>date)),'Já existe medição ou movimento posterior')
  e.delta[e.i]=round(e.volume*e.density-summary(s,e.i).balance)
  m.density=e.density
 }else if(type==='load'){
  e.count=num(b.count,1,999);check(Number.isInteger(e.count))
  e.note=clean(b.note)
 }else if(type==='reversal'){
  const t=events.find(x=>x.id===b.target)
  check(t&&reversible.includes(t.type),'Selecione um lançamento')
  check(!t.reversedBy,'Lançamento já estornado')
  e.target=t.id;e.of=t.type;e.date=t.date;e.doc=t.doc;e.i=t.i;e.note=clean(b.note)
  for(const [k,q] of Object.entries(t.delta)){
   e.delta[k]=-q
   check(!events.some(x=>x.type==='survey'&&x!==t&&!x.reversedBy&&x.i===+k&&x.date>=t.date),'Material fechado por medição posterior. Corrija na próxima medição.')
  }
  check(t.type!=='survey'||!events.some(x=>x.date>t.date&&!x.reversedBy&&Object.hasOwn(x.delta,t.i)),'Há movimentos depois desta medição. Registre nova medição.')
  t.reversedBy=e.id
  events.push(e);s.rev++
  return e
 }else{
  check(m.active!==false,'Material desativado')
  check(type!=='buy'||!m.made,'Selecione insumo comprado')
  e.note=clean(b.note);e.delta[e.i]=positive(b.qty)*(type==='buy'?1:-1)
  if(type==='scale'){
   if(b.plate)e.plate=clean(String(b.plate)).toUpperCase()
   for(const k of ['gross','tare'])if(b[k]!==undefined&&b[k]!=='')e[k]=num(b[k])
  }
 }
 if(links[type]){
  const [list,field]=links[type],hit=listsOf(s)[list].find(x=>canonical(x.name)===canonical(e.note||''))
  if(hit)e[field]=hit.name
 }
 if(type==='buy'&&b.price!==undefined&&b.price!==''){e.price=num(b.price,0,1e7);e.value=round(e.price*e.delta[e.i])}
 if(['scale','load'].includes(type))check(!events.some(x=>['scale','load'].includes(x.type)&&!x.reversedBy&&x.doc===e.doc&&x.i!==e.i),'Material diferente no ticket')
 for(const i of Object.keys(e.delta)){
  check(!events.some(x=>x.type==='survey'&&!x.reversedBy&&x.i===+i&&x.date>=date),'Material fechado até esta data')
 }
 events.push(e);s.rev++
 return e
}
export function batch(s,list,user){
 check(Array.isArray(list)&&list.length>0&&list.length<=3000,'Nenhuma linha válida para importar')
 list.forEach((b,n)=>{
  try{apply(s,{...b,type:'scale'},user)}
  catch(err){throw Error('Linha '+(b.line??n+1)+': '+err.message)}
 })
}
