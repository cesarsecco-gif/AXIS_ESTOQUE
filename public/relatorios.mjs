// Relatórios calculados a partir dos movimentos já gravados. Funções puras: recebem o estado de um
// ambiente e devolvem {title, period, sections:[{name, cols, rows, total?, note?}]}, com números crus
// para a tela formatar e o Excel guardar como número. Datas no formato aaaa-mm-dd.
import {activeDemands,demandStatus,goalFlow,kinds,plants,reasons,round,today} from './core.mjs'

export const reports={
 daily:'Boletim diário',
 movement:'Resumo de movimentação',
 reconcile:'Conciliação de tickets',
 gaps:'Faltas e sobras no inventário',
 closing:'Fechamento entre inventários',
 costs:'Custos e produtividade da britagem',
 stops:'Paradas e disponibilidade',
 demand:'Demanda da obra',
 goals:'Avanço das metas',
 audit:'Estornos e lançamentos',
 fronts:'Saídas por frente',
 plates:'Saídas por placa',
 loads:'Conchadas por pá',
 purchases:'Compras por fornecedor',
 cover:'Cobertura de estoque'
}
// Relatórios de uma data só (os demais usam período).
export const single=['daily','demand','goals','cover']
export const days=(date,n)=>new Date(Date.parse(date+'T12:00:00Z')+n*864e5).toISOString().slice(0,10)
export const monthStart=(ref=today())=>ref.slice(0,8)+'01'
const br=d=>d.split('-').reverse().join('/')
const span=(from,to)=>from===to?br(from):br(from)+' a '+br(to)
const pct=(a,b)=>b?Math.round(a/b*1000)/10:null,dec=(x,n=2)=>Math.round(x*10**n)/10**n
const sum=list=>round(list.reduce((n,x)=>n+(+x||0),0))
const ordered=s=>[...s.events].sort((a,b)=>a.date.localeCompare(b.date)||a.id-b.id)
// Estorno conta na mesma coluna do lançamento que ele desfaz.
const flows={shift:'Produção',buy:'Compras',scale:'Balança',mix:'Usinas',survey:'Ajustes de inventário'}
const flowOf=e=>flows[e.type==='reversal'?e.of:e.type]
const live=e=>!e.reversedBy&&e.type!=='reversal'
const inside=(e,from,to)=>e.date>=from&&e.date<=to
const stopsOf=e=>e.stops?.length?e.stops:e.stop?[{reason:'Não detalhado',min:e.stop}]:[]

// Saldo inicial, entradas e saídas por origem e saldo final de cada material no período.
export function movement(s,from,to){
 const cols=['Material','Saldo inicial (t)',...Object.values(flows).map(f=>f+' (t)'),'Saldo final (t)']
 const rows=s.materials.map((m,i)=>{
  const open=sum(s.events.filter(e=>e.date<from).map(e=>e.delta[i]))
  const by=Object.values(flows).map(f=>sum(s.events.filter(e=>inside(e,from,to)&&flowOf(e)===f).map(e=>e.delta[i])))
  return {used:open||by.some(Boolean),row:[m.name,open,...by,round(open+sum(by))]}
 }).filter(x=>x.used).map(x=>x.row)
 return {name:'Movimentação por material',cols,rows,note:'Saídas e consumos aparecem negativos. Estornos entram na coluna do lançamento estornado.'}
}

function plantsTable(s,from,to){
 const map=new Map()
 for(const e of s.events)if(e.type==='mix'&&live(e)&&inside(e,from,to)){
  const r=s.recipes.find(x=>x.name===e.recipe)||{}
  const k=e.recipe,x=map.get(k)||{qty:0,n:0,unit:r.unit||'t',plant:plants[r.plant]||'—'}
  x.qty=round(x.qty+e.qty);x.n++;map.set(k,x)
 }
 const rows=[...map].sort((a,b)=>a[1].plant.localeCompare(b[1].plant)||a[0].localeCompare(b[0])).map(([k,x])=>[x.plant,k,x.unit,x.qty,x.n])
 return {name:'Produção das usinas por traço',cols:['Usina','Traço','Unidade','Quantidade','Lançamentos'],rows}
}

export function daily(s,date){
 const shifts=s.events.filter(e=>e.type==='shift'&&live(e)&&e.date===date)
 const made=s.materials.map((m,i)=>[m.name,i]).filter(([,i])=>shifts.some(e=>e.delta[i]))
 const rows=shifts.map(e=>[e.doc,e.note,e.start,e.end,round(e.end-e.start),e.stop||0,e.hours,...made.map(([,i])=>e.delta[i]||0)])
 const total=rows.length?['Total','',null,null,sum(rows.map(r=>r[4])),sum(rows.map(r=>r[5])),sum(rows.map(r=>r[6])),...made.map((_,k)=>sum(rows.map(r=>r[7+k])))]:null
 const why={}
 for(const e of shifts)for(const p of stopsOf(e))why[p.reason]=(why[p.reason]||0)+p.min
 const scale=s.events.filter(e=>e.type==='scale'&&live(e)&&e.date===date)
 const out=new Map()
 for(const e of scale){const k=s.materials[e.i].name,x=out.get(k)||{t:0,n:0};x.t=round(x.t-e.delta[e.i]);x.n++;out.set(k,x)}
 return {title:reports.daily,period:br(date),sections:[
  {name:'Turnos da britagem',cols:['Turno','Britador / operador','Horímetro inicial','Horímetro final','Horas de horímetro','Paradas (min)','Horas produtivas',...made.map(([n])=>n+' (t)')],rows,total},
  {name:'Paradas do dia',cols:['Motivo','Minutos'],rows:Object.entries(why).sort((a,b)=>b[1]-a[1])},
  {name:'Saídas pela balança',cols:['Material','Tickets','Peso líquido (t)'],rows:[...out].map(([k,x])=>[k,x.n,x.t]),total:scale.length?['Total',scale.length,sum([...out.values()].map(x=>x.t))]:null},
  plantsTable(s,date,date),
  movement(s,date,date)
 ]}
}

export function summaryReport(s,from,to){
 return {title:reports.movement,period:span(from,to),sections:[movement(s,from,to),plantsTable(s,from,to)]}
}

// Para cada medição topográfica, compara o saldo calculado com o medido e mostra a taxa
// média que teria fechado a conta desde a medição anterior do mesmo material.
export function closing(s,from,to){
 const rows=[]
 s.materials.forEach((m,i)=>{
  const list=s.events.filter(e=>e.type==='survey'&&!e.reversedBy&&e.i===i).sort((a,b)=>a.date.localeCompare(b.date))
  list.forEach((b,k)=>{
   if(!k||!inside(b,from,to))return
   const a=list[k-1],measured=round(b.volume*b.density),diff=b.delta[i],theory=round(measured-diff)
   const shifts=s.events.filter(e=>e.type==='shift'&&live(e)&&e.date>a.date&&e.date<=b.date&&e.delta[i])
   const made=sum(shifts.map(e=>e.delta[i])),hours=sum(shifts.map(e=>e.hours))
   const base=made||Math.abs(theory)
   rows.push([m.name,br(a.date),br(b.date),theory,measured,diff,pct(diff,base),made,hours,hours?dec(made/hours):null,hours?dec((made+diff)/hours):null])
  })
 })
 return {title:reports.closing,period:span(from,to),sections:[{name:'Saldo calculado × medido',cols:['Material','Medição anterior','Medição','Saldo calculado (t)','Saldo medido (t)','Diferença (t)','Diferença (%)','Produção estimada (t)','Horas produtivas','Taxa usada (t/h)','Taxa que fecharia (t/h)'],rows,
  note:'A diferença em % é sobre a produção estimada no intervalo; sem produção, sobre o saldo calculado. Positiva: havia mais material do que o calculado. Mostra as medições do período que têm uma medição anterior do mesmo material.'}]}
}

export function stops(s,from,to){
 const shifts=s.events.filter(e=>e.type==='shift'&&live(e)&&inside(e,from,to))
 const why=Object.fromEntries([...reasons,'Não detalhado'].map(r=>[r,{min:0,n:0}]))
 for(const e of shifts)for(const p of stopsOf(e)){why[p.reason].min+=p.min;why[p.reason].n++}
 const meter=sum(shifts.map(e=>e.end-e.start)),stop=sum(shifts.map(e=>e.stop||0)),prod=sum(shifts.map(e=>e.hours))
 const byDay=new Map()
 for(const e of shifts){const x=byDay.get(e.date)||{n:0,meter:0,stop:0,prod:0};x.n++;x.meter=round(x.meter+e.end-e.start);x.stop+=e.stop||0;x.prod=round(x.prod+e.hours);byDay.set(e.date,x)}
 return {title:reports.stops,period:span(from,to),sections:[
  {name:'Resumo',cols:['Turnos','Horas de horímetro','Horas paradas','Horas produtivas','Utilização (%)'],rows:[[shifts.length,meter,round(stop/60),prod,pct(prod,meter)]],note:'Utilização = horas produtivas ÷ horas de horímetro. Considera só paradas com o horímetro rodando, como são lançadas no turno.'},
  {name:'Paradas por motivo',cols:['Motivo','Ocorrências','Minutos','Horas','Participação (%)'],rows:Object.entries(why).filter(([,x])=>x.n).sort((a,b)=>b[1].min-a[1].min).map(([r,x])=>[r,x.n,x.min,round(x.min/60),pct(x.min,stop)??0])},
  {name:'Por dia',cols:['Data','Turnos','Horas de horímetro','Paradas (min)','Horas produtivas','Utilização (%)'],rows:[...byDay].sort((a,b)=>a[0].localeCompare(b[0])).map(([d,x])=>[br(d),x.n,x.meter,x.stop,x.prod,pct(x.prod,x.meter)])}
 ]}
}

// Acumulado até `to` contra a meta (turnos na britagem, compras nos materiais de terceiros), com ritmo
// dos últimos 14 dias e término previsto nesse ritmo.
export function goals(s,to){
 const from=days(to,-13),byDemand=new Set(demandStatus(s,to).materials.map(x=>x.i))
 const rows=made=>s.materials.flatMap((m,i)=>{
  if(!!m.made!==made||!m.goal||byDemand.has(i))return []
  const type=goalFlow(m),counts=e=>(e.type===type||e.type==='reversal'&&e.of===type)&&e.date<=to
  const done=sum(s.events.filter(counts).map(e=>e.delta[i]))
  const pace=dec(sum(s.events.filter(e=>counts(e)&&e.date>=from).map(e=>e.delta[i]))/14)
  const left=Math.max(0,round(m.goal-done))
  return [[m.name,m.goal,done,pct(done,m.goal),left,pace,left&&pace>0?Math.ceil(left/pace):null,left?pace>0?br(days(to,Math.ceil(left/pace))):'Sem ritmo':'Concluída']]
 })
 const cols=done=>['Material','Meta (t)',done,'Avanço (%)','Falta (t)','Ritmo 14 dias (t/dia)','Dias restantes','Término previsto']
 return {title:reports.goals,period:'até '+br(to),sections:[
  {name:'Metas de produção da britagem',cols:cols('Produzido (t)'),rows:rows(true),note:'Produção estimada pelos turnos, desde a abertura, sem o estoque inicial. Ritmo = produção dos 14 dias até a data final ÷ 14, contando dias sem turno. Metas cadastradas em Parâmetros.'},
  {name:'Metas de materiais de terceiros',cols:cols('Recebido (t)'),rows:rows(false),note:'Compras lançadas em Insumos, desde a abertura, sem o estoque inicial. Ritmo = recebido nos 14 dias até a data final ÷ 14, contando dias sem compra.'+(activeDemands(s).length?' Materiais com demanda da obra ficam no relatório Demanda da obra.':'')}
 ]}
}

// Serviços cadastrados na demanda e o que ainda falta de cada material, na data `to`.
export function demand(s,to){
 const {services,materials}=demandStatus(s,to)
 const lack=(name,made)=>{
  const list=materials.filter(x=>!!s.materials[x.i].made===made)
  return {name,cols:['Material','Necessidade (t)','Estoque (t)',made?'Falta britar (t)':'Falta comprar (t)','Situação'],rows:list.map(x=>[s.materials[x.i].name,x.need,x.stock,x.lack,x.lack?'Falta material':'Atendida'])}
 }
 return {title:reports.demand,period:'até '+br(to),sections:[
  {name:'Serviços',cols:['Serviço','Traço ou material','Início','Unidade','Demanda','Executado','Avanço (%)','Falta executar','Ritmo 14 dias (por dia)','Término previsto'],
   rows:services.map(d=>[d.name,d.recipe||s.materials[d.i].name+(d.front?' · '+d.front:''),br(d.from),d.unit,d.qty,d.done,pct(d.done,d.qty),d.left,dec(d.pace),d.left?d.pace>0?br(days(to,Math.ceil(d.left/d.pace))):'Sem ritmo':'Concluída']),
   note:'Executado = lançamentos de Usinas com os traços do serviço ou, no material aplicado direto, saídas da Balança, desde a data de início e sem estornos. Usa a demanda cadastrada hoje.'},
  lack('Materiais da britagem',true),
  {...lack('Materiais de terceiros',false),note:'Necessidade = falta executar × traço, somando os serviços. O que falta britar ou comprar é a necessidade menos o estoque. Saldo negativo conta como estoque zero.'}
 ]}
}

export function audit(s,from,to){
 const reversals=ordered(s).filter(e=>e.type==='reversal'&&inside(e,from,to)).map(e=>{
  const t=s.events.find(x=>x.id===e.target)||{}
  return [br(e.date),(e.at||'').slice(0,10).split('-').reverse().join('/'),kinds[e.of]||e.of,e.doc||'',s.materials[e.i]?.name||t.recipe||'',sum(Object.values(e.delta)),e.note,e.user,t.user||'']
 })
 const by=new Map()
 for(const e of s.events)if(inside(e,from,to)){const k=e.user+'\u0000'+e.type;by.set(k,(by.get(k)||0)+1)}
 const users=[...new Set([...by.keys()].map(k=>k.split('\u0000')[0]))].sort()
 const types=Object.keys(kinds).filter(t=>[...by.keys()].some(k=>k.endsWith('\u0000'+t)))
 return {title:reports.audit,period:span(from,to),sections:[
  {name:'Estornos',cols:['Data do lançamento','Estornado em','Origem','Documento','Material / traço','Variação devolvida (t)','Motivo','Estornado por','Lançado por'],rows:reversals},
  {name:'Lançamentos por usuário',cols:['Usuário',...types.map(t=>kinds[t]),'Total'],rows:users.map(u=>{const n=types.map(t=>by.get(u+'\u0000'+t)||0);return [u,...n,sum(n)]})}
 ]}
}

// Agrupa por chaves e soma campos; devolve [[...chaves, {soma}], ...] em ordem.
function group(list,keys,add){
 const map=new Map()
 for(const e of list){const k=keys(e),id=JSON.stringify(k),x=map.get(id)||{k,v:{}};add(x.v,e);map.set(id,x)}
 return [...map.values()].sort((a,b)=>a.k.join('\u0000').localeCompare(b.k.join('\u0000'))).map(x=>[...x.k,x.v])
}
const inc=(v,k,q)=>{v[k]=round((v[k]||0)+q)}
// Nome do cadastro quando o lançamento tem vínculo; senão o texto digitado, marcado como sem cadastro.
const tag=(e,field)=>e[field]||(e.note?e.note+' (sem cadastro)':'—')
const outs=(s,from,to,type)=>s.events.filter(e=>e.type===type&&live(e)&&inside(e,from,to))

export function fronts(s,from,to){
 const scale=group(outs(s,from,to,'scale'),e=>[tag(e,'front'),s.materials[e.i].name],(v,e)=>{inc(v,'n',1);inc(v,'t',-e.delta[e.i])})
 const mix=group(outs(s,from,to,'mix'),e=>{const r=s.recipes.find(x=>x.name===e.recipe)||{};return [tag(e,'front'),e.recipe,r.unit||'t']},(v,e)=>{inc(v,'n',1);inc(v,'q',e.qty)})
 const totals=group(outs(s,from,to,'scale'),e=>[tag(e,'front')],(v,e)=>{inc(v,'n',1);inc(v,'t',-e.delta[e.i])})
 return {title:reports.fronts,period:span(from,to),sections:[
  {name:'Total por frente (balança)',cols:['Frente / destino','Viagens','Peso líquido (t)'],rows:totals.map(([f,v])=>[f,v.n,v.t]),total:totals.length?['Total',sum(totals.map(x=>x[1].n)),sum(totals.map(x=>x[1].t))]:null},
  {name:'Balança por frente e material',cols:['Frente / destino','Material','Viagens','Peso líquido (t)'],rows:scale.map(([f,m,v])=>[f,m,v.n,v.t])},
  {name:'Usinados por frente',cols:['Frente','Traço','Unidade','Lançamentos','Quantidade'],rows:mix.map(([f,r,u,v])=>[f,r,u,v.n,v.q])}
 ]}
}

export function plates(s,from,to){
 const rows=group(outs(s,from,to,'scale'),e=>[e.plate||'Sem placa'],(v,e)=>{inc(v,'n',1);inc(v,'t',-e.delta[e.i]);v.m=[...new Set([...(v.m||[]),s.materials[e.i].name])];v.f=[...new Set([...(v.f||[]),tag(e,'front')])]})
 return {title:reports.plates,period:span(from,to),sections:[{name:'Viagens por veículo',cols:['Placa','Viagens','Peso líquido (t)','Média por viagem (t)','Materiais','Frentes / destinos'],rows:rows.map(([p,v])=>[p,v.n,v.t,round(v.t/v.n),v.m.join(', '),v.f.join(', ')]),total:rows.length?['Total',sum(rows.map(x=>x[1].n)),sum(rows.map(x=>x[1].t)),null,'','']:null,note:'Placa vem da balança (lançamento manual ou importação).'}]}
}

// Conchadas vinculadas a um ticket da balança ativo: peso líquido ÷ número de conchadas.
export function loads(s,from,to){
 const tickets=new Map()
 for(const t of s.events)if(t.type==='scale'&&live(t))tickets.set(t.doc,t)
 const linked=[]
 let waiting=0
 for(const e of s.events){
  if(e.type!=='load'||!live(e))continue
  const t=tickets.get(e.doc)
  if(t){
   if(inside(t,from,to))linked.push({e,t})
  }else if(inside(e,from,to))waiting++
 }
 const rows=group(linked,({e})=>[tag(e,'equip'),s.materials[e.i].name],(v,{e,t})=>{inc(v,'n',1);inc(v,'c',e.count);inc(v,'w',-t.delta[t.i]);const p=-t.delta[t.i]/e.count;v.min=Math.min(v.min??p,p);v.max=Math.max(v.max??p,p)})
 return {title:reports.loads,period:span(from,to),sections:[{name:'Peso por conchada',cols:['Pá carregadeira','Material','Cargas','Conchadas','Peso líquido (t)','Média (t/conchada)','Menor (t/conchada)','Maior (t/conchada)'],rows:rows.map(([p,m,v])=>[p,m,v.n,v.c,v.w,round(v.w/v.c),round(v.min),round(v.max)]),note:'Peso pela data da pesagem. Pendências pela data da carga.'+(waiting?' '+waiting+' carga(s) do período ainda sem peso.':'')}]}
}

export function purchases(s,from,to){
 const list=outs(s,from,to,'buy')
 const rows=group(list,e=>[tag(e,'supplier'),s.materials[e.i].name],(v,e)=>{inc(v,'n',1);inc(v,'t',e.delta[e.i]);if(e.value!==undefined){inc(v,'pt',e.delta[e.i]);inc(v,'r',e.value)}})
 const avg=group(list.filter(e=>e.value!==undefined),e=>[s.materials[e.i].name],(v,e)=>{inc(v,'t',e.delta[e.i]);inc(v,'r',e.value)})
 return {title:reports.purchases,period:span(from,to),sections:[
  {name:'Compras por fornecedor e material',cols:['Fornecedor','Material','Notas','Quantidade (t)','Valor (R$)','Custo médio (R$/t)'],rows:rows.map(([f,m,v])=>[f,m,v.n,v.t,v.r??null,v.pt?round(v.r/v.pt):null]),total:rows.length?['Total','',sum(rows.map(x=>x[2].n)),null,sum(rows.map(x=>x[2].r||0)),null]:null,note:'Valor e custo médio consideram só as notas com preço informado.'},
  {name:'Custo médio por material',cols:['Material','Quantidade com preço (t)','Valor (R$)','Custo médio (R$/t)'],rows:avg.map(([m,v])=>[m,v.t,v.r,round(v.r/v.t)])}
 ]}
}

// Saldo na data e consumo (balança + usinas) dos 14 dias até ela; dias até zerar nesse ritmo.
export function cover(s,to){
 const from=days(to,-13),rows=[]
 s.materials.forEach((m,i)=>{
  const balance=sum(s.events.filter(e=>e.date<=to).map(e=>e.delta[i]))
  const used=-sum(s.events.filter(e=>inside(e,from,to)&&(['scale','mix'].includes(e.type)||e.type==='reversal'&&['scale','mix'].includes(e.of))).map(e=>e.delta[i]))
  if(!balance&&!used)return
  // Mesma precisão de seis casas do estoque. Evita arredondar a média antes da divisão.
  const daily=used/14,d=used>0?Math.round(Math.max(0,balance)*1e6)*14/Math.round(used*1e6):null
  rows.push([m.name,balance,used,dec(daily),d===null?null:Math.floor(d),d===null?'Sem consumo':br(days(to,Math.floor(d)))])
 })
 rows.sort((a,b)=>(a[4]??1e9)-(b[4]??1e9))
 return {title:reports.cover,period:'em '+br(to),sections:[{name:'Dias de estoque',cols:['Material','Saldo (t)','Saídas e consumo em 14 dias (t)','Média diária (t/dia)','Dias de estoque','Zera em'],rows,note:'Ordenado do menor para o maior número de dias. Não considera a produção futura da britagem nem compras programadas.'}]}
}

// Conchadas da bica por material: produção contada e, com o horímetro da correia, t/h da correia.
function beltSection(s,shifts){
 const v={}
 for(const e of shifts)for(const p of e.piles||[]){
  const x=v[p.i]||={shifts:new Set(),count:0,tons:0,belt:0,beltTons:0}
  x.shifts.add(e.id);x.count+=p.count;x.tons+=p.tons
  if(p.belt){x.belt+=p.belt;x.beltTons+=p.tons}
 }
 const rows=Object.entries(v).sort((a,b)=>a[0]-b[0]).map(([i,x])=>[s.materials[i].name,x.shifts.size,x.count,round(x.tons/x.count),round(x.tons),x.belt?round(x.belt):null,x.belt?round(x.beltTons/x.belt):null])
 return {name:'Produção por correia (conchadas da bica)',cols:['Material','Turnos','Conchadas','t por concha (média)','Produção contada (t)','Horas de correia','t/h da correia'],rows,
  note:'Só turnos com conchadas informadas. A produção horária usa apenas as linhas com horímetro da correia.'}
}
function costs(s,from,to){
 const shifts=outs(s,from,to,'shift')
 const production=e=>sum(Object.values(e.delta))
 const priced=e=>e.cost!==undefined
 const rate=(n,d)=>d?round(n/d):null
 const add=(v,e)=>{
  const t=production(e)
  inc(v,'count',1)
  inc(v,'hours',e.hours)
  inc(v,'stop',e.stop||0)
  inc(v,'tons',t)
  if(priced(e)){
   inc(v,'priced',1)
   inc(v,'cost',e.cost)
   inc(v,'base',t)
  }
 }
 const line=([name,v])=>[name,v.count,v.hours,v.stop,v.tons,rate(v.tons,v.hours),v.count-(v.priced||0),v.base||0,v.cost??null,rate(v.cost,v.base)]
 const rows=group(shifts,e=>[tag(e,'equip')],add).map(line)
 const total={}
 shifts.forEach(e=>add(total,e))
 return {title:reports.costs,period:span(from,to),sections:[
  {name:'Resultado por britador',cols:['Britador','Turnos','Horas produtivas','Paradas (min)','Produção estimada (t)','t/h produtiva','Turnos sem custo informado','Produção com custo (t)','Custo informado (R$)','R$/t'],rows,total:rows.length?line(['Total',total]):null,
   note:'A produção vem das conchadas da bica, quando informadas, e das taxas cadastradas para os demais materiais. A produtividade inclui todos os turnos ativos. O custo por tonelada divide os custos informados pela produção dos mesmos turnos.'},
  {name:'Conferência por turno',cols:['Data','Código','Britador','Horas produtivas','Produção estimada (t)','Custo (R$)','R$/t'],
   rows:shifts.map(e=>[br(e.date),e.doc,tag(e,'equip'),e.hours,production(e),e.cost??null,priced(e)?rate(e.cost,production(e)):null])},
  beltSection(s,shifts)
 ]}
}

function reconcile(s,from,to){
 const tickets=new Map()
 for(const e of s.events){
  if(!live(e)||!['load','scale'].includes(e.type))continue
  if(!tickets.has(e.doc))tickets.set(e.doc,{})
  tickets.get(e.doc)[e.type]=e
 }
 const pending=[],matched=[]
 for(const [doc,{load,scale}] of tickets){
  if(!inside(scale||load,from,to))continue
  const weight=scale?-scale.delta[scale.i]:null
  const status=!scale?'Sem pesagem':!load?'Sem contagem':load.i!==scale.i?'Material divergente':'Conciliado'
  const ok=status==='Conciliado'
  const row=[doc,status,load?br(load.date):null,scale?br(scale.date):null,load?s.materials[load.i].name:null,scale?s.materials[scale.i].name:null,load?tag(load,'equip'):null,scale?.plate||null,load?.count??null,weight,ok?round(weight/load.count):null]
  if(ok)matched.push(row)
  else pending.push(row)
 }
 const cols=['Ticket','Situação','Carga','Pesagem','Material da pá','Material da balança','Pá','Placa','Conchadas','Peso (t)','t/conchada']
 return {title:reports.reconcile,period:span(from,to),sections:[
  {name:'Pendências · '+pending.length,cols,rows:pending,note:'Confira o ticket e o material no extrato antes de corrigir. Uma pesagem sem contagem pode ser válida. O período segue a pesagem ou, se ela faltar, a carga.'},
  {name:'Tickets conciliados · '+matched.length,cols,rows:matched,note:'O vínculo usa o ticket ativo em todo o histórico, mesmo quando a carga e a pesagem estão em meses diferentes.'}
 ]}
}

function gaps(s,from,to){
 const rows=[]
 for(const [name,previous,date,theory,measured,diff] of closing(s,from,to).sections[0].rows){
  if(diff===0)continue
  rows.push([name,previous,date,theory,measured,Math.max(0,-diff),Math.max(0,diff)])
 }
 rows.sort((a,b)=>b[5]-a[5]||b[6]-a[6])
 return {title:reports.gaps,period:span(from,to),sections:[{
  name:'Diferenças a investigar',cols:['Material','Medição anterior','Fechamento','Calculado (t)','Medido (t)','Falta (t)','Sobra (t)'],rows,
  total:rows.length?['Total','','',null,null,sum(rows.map(r=>r[5])),sum(rows.map(r=>r[6]))]:null,
  note:'Somente fechamentos com diferença e medição anterior. Uma falta pode refletir erro de volume, densidade ou produção estimada. Confira também os tickets antes de concluir que houve perda física. O inventário já ajustou o saldo.'
 }]}
}

export function build(s,kind,from,to){
 if(kind==='daily')return daily(s,to)
 if(kind==='demand')return demand(s,to)
 if(kind==='goals')return goals(s,to)
 if(kind==='cover')return cover(s,to)
 if(from>to)throw Error('A data inicial é depois da final')
 return {movement:summaryReport,costs,reconcile,gaps,closing,stops,audit,fronts,plates,loads,purchases}[kind](s,from,to)
}

// Linhas para o Excel: título, período e cada seção com seu cabeçalho, separadas por linha vazia.
export function sheet(r){
 const out=[[r.title+' · '+r.period]]
 for(const x of r.sections){
  out.push([],[x.name],x.cols,...x.rows)
  if(x.total)out.push(x.total.map(v=>v??''))
  if(!x.rows.length)out.push(['Sem registros'])
  if(x.note)out.push([x.note])
 }
 return out
}
