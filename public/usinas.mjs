import {allowed,round} from './core.mjs'

// As baixas gravadas são a fonte histórica, mesmo após uma nova versão do traço.
export function production(state,user,f={}){
 const recipes=new Map(state.recipes.map(r=>[r.name,r]))
 const totals={},units={'t':0,'m³':0},columns=new Set(),daily=new Map()
 let count=0,consumption=0
 const rows=[]
 for(const e of state.events){
  if(e.type!=='mix'||(f.from&&e.date<f.from)||(f.to&&e.date>f.to))continue
  const recipe=recipes.get(e.recipe)
  if(!allowed(user,recipe)||(f.product&&e.recipe!==f.product))continue
  if(f.input&&!(e.delta[f.input]<0))continue
  const unit=recipe?.unit
  const used=Object.entries(e.delta)
  const total=round(used.reduce((n,[,v])=>n-v,0))
  rows.push({e,unit,total})
  for(const [i] of used)columns.add(i)
  if(e.reversedBy)continue
  count++
  consumption=round(consumption+total)
  for(const [i,v] of used)totals[i]=round((totals[i]||0)-v)
  if(unit){
   units[unit]=round((units[unit]||0)+e.qty)
   if(!daily.has(e.date))daily.set(e.date,{'t':0,'m³':0})
   const day=daily.get(e.date)
   day[unit]=round((day[unit]||0)+e.qty)
  }
 }
 rows.sort((a,b)=>b.e.date.localeCompare(a.e.date)||b.e.id-a.e.id)
 return {rows,count,units,totals,consumption,columns:[...columns].sort((a,b)=>a-b),daily:[...daily].sort(([a],[b])=>b.localeCompare(a))}
}

const fmt=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:6})
const date=d=>d.split('-').reverse().join('/')
const quantity=(n,u)=>fmt(n)+' '+u
export function mountMix(el,state,user,filters,esc,canReverse){
 const options=items=>items.map(([value,name])=>`<option value="${esc(value)}">${esc(name)}</option>`).join('')
 const recipes=state.recipes.filter(r=>allowed(user,r))
 const inputs=new Set(recipes.flatMap(r=>Object.keys(r.kg)))
 el.innerHTML=`<div class="line"><h2>Produção das usinas</h2><button type="button" data-clear>Limpar filtros</button></div>
 <div class="fields mixFilters">
 <label>Data específica<input type="date" name="day"></label>
 <label>De<input type="date" name="from"></label><label>Até<input type="date" name="to"></label>
 <label>Material usinado / traço<select name="product"><option value="">Todos</option>${options(recipes.map(r=>[r.name,r.name]))}</select></label>
 <label>Insumo consumido<select name="input"><option value="">Todos</option>${options(state.materials.map((m,i)=>[String(i),m.name]).filter(([i])=>inputs.has(i)))}</select></label></div>
 <div data-results></div>`
 const fields=[...el.querySelectorAll('[name]')]
 const result=el.querySelector('[data-results]')
 function draw(){
  for(const field of fields){
   field.value=filters[field.name]||''
   filters[field.name]=field.value
  }
  if(filters.from&&filters.to&&filters.from>filters.to){
   result.innerHTML='<p class="bad alert" role="alert">O início do período deve ser anterior ou igual ao fim.</p>'
   return
  }
  const data=production(state,user,filters.day?{...filters,from:filters.day,to:filters.day}:filters)
  const {rows,columns,totals,count,units,consumption,daily}=data
  const metrics=[['Produção em massa',quantity(units.t,'t')],['Produção em volume',quantity(units['m³'],'m³')],...(units['m²']?[['Área executada',quantity(units['m²'],'m²')]]:[]),['Consumo total',quantity(consumption,'t')],['Lotes válidos',fmt(count)]]
  if(filters.input)metrics.push([state.materials[filters.input].name+' consumido',quantity(totals[filters.input]||0,'t')])
  const bars=Object.keys(units).filter(u=>units[u]>0).map(u=>{
   const days=daily.filter(([,v])=>v[u]>0)
   const max=days.reduce((n,[,v])=>Math.max(n,v[u]),0)
   return `<div><h3>Produção diária · ${u}</h3><div class="mixDays">${days.map(([d,v])=>`<button type="button" data-day="${d}" aria-label="Filtrar ${date(d)}, ${quantity(v[u],u)}"><span>${date(d)}</span><progress value="${v[u]}" max="${max}"></progress><b>${quantity(v[u],u)}</b></button>`).join('')}</div></div>`
  }).join('')
  const body=rows.map(({e,unit,total})=>`<tr class="${e.reversedBy?'cancelled':''}"><td>${date(e.date)}</td><td>${esc(e.doc)}</td><td>${esc(e.recipe)}</td>
   <td class="n">${quantity(e.qty,unit||'—')}</td>
   ${columns.map(i=>`<td class="n">${Object.hasOwn(e.delta,i)?fmt(-e.delta[i]||0):'—'}</td>`).join('')}
   <td class="n">${fmt(total)}</td><td>${esc(e.note)}</td><td>${esc(e.user)}</td>
   <td>${e.reversedBy?'<span class="tag warn">Estornado</span>':canReverse?`<button class="link" data-reverse="${esc(e.id)}">Estornar</button>`:''}</td></tr>`).join('')
  result.innerHTML=`<div class="grid mixMetrics" aria-live="polite">${metrics.map(([k,v])=>`<div><small>${esc(k)}</small><strong>${v}</strong></div>`).join('')}</div>
   ${bars?`<p class="muted">Selecione uma barra para consultar o dia. Cada unidade tem sua própria escala.</p><div class="mixGraphs">${bars}</div>`:''}
   <h2>Lançamentos e consumo por insumo</h2><p class="muted">Consumo em toneladas. Os totais consideram todos os insumos dos lotes filtrados e excluem estornos.</p>
   ${rows.length?`<div class="scroll"><table class="mixTable"><thead><tr><th>Data</th><th>Ticket / lote</th><th>Traço</th><th class="n">Produção</th>${columns.map(i=>`<th class="n">${esc(state.materials[i].name)} (t)</th>`).join('')}<th class="n">Consumo (t)</th><th>Frente</th><th>Usuário</th><th>Situação / ação</th></tr></thead><tbody>${body}</tbody><tfoot><tr><td colspan="4">Total dos lotes válidos</td>${columns.map(i=>`<td class="n">${fmt(totals[i]||0)}</td>`).join('')}<td class="n">${fmt(consumption)}</td><td colspan="3"></td></tr></tfoot></table></div>`:'<p class="alert">Nenhum lançamento para estes filtros.</p>'}`
 }
 function update(name,value){
  if(name==='day'){filters.from='';filters.to=''}
  if(name==='from'||name==='to')filters.day=''
  filters[name]=value
  draw()
 }
 el.onchange=e=>update(e.target.name,e.target.value)
 el.onclick=e=>{
  const btn=e.target.closest('button')
  if(btn?.hasAttribute('data-clear')){for(const f of fields)filters[f.name]='';draw()}
  if(btn?.dataset.day)update('day',btn.dataset.day)
 }
 draw()
}
