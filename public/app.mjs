import {rights,kinds,today,summary,changes,round} from './core.mjs'
const $=s=>document.querySelector(s)
const root=$('#root')
const fmt=n=>Number(n).toLocaleString('pt-BR',{maximumFractionDigits:3})
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const br=d=>d.split('-').reverse().join('/')
const brand=`<div class="brand"><svg viewBox="0 0 40 36" aria-hidden="true"><path fill="#bd400d" d="M0 33 18 2h6L7 33zm12 0L26 9l14 24h-8l-6-12-7 12z"/></svg><div>Axis <span>Estoque</span></div></div>`
const names={home:'Painel de estoque',...kinds,ledger:'Extrato',users:'Usuários',sim:'Simulação'}
const paths={home:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',shift:'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 6v6l4 2',load:'M2 6h12v10H2z M14 9h5l3 4v3h-8M5 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0M15 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0',scale:'M12 3v18M6 21h12M2 6h20M6 6l-4 9h8zM18 6l-4 9h8z',mix:'M3 21V4h4v9l7-5v5l7-5v13z',buy:'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',survey:'M2 20 9 6l5 8 3-5 5 11z',ledger:'M3 5h18M3 12h18M3 19h18',config:'M3 6h18M3 17h18M7 3v6M17 14v6',recipe:'M12 3v18M3 12h18',users:'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 21a8 8 0 0 1 16 0',sim:'M9 3h6M10 3v7L3 21h18l-7-11V3'}
let state,user,users,page='home',mode='sim',filter='',timer
function say(msg){const n=$('#notice');n.hidden=false;n.textContent=msg;clearTimeout(timer);timer=setTimeout(()=>n.hidden=true,5000)}
async function api(url,body={}){
 const res=await fetch('/'+url,{method:'POST',headers:{'Content-Type':'application/json','X-Axis':'1'},body:JSON.stringify({...body,mode,rev:state?.rev})})
 const data=await res.json()
 if(res.status===401){login();return false}
 if(!res.ok)throw Error(data.error||'Erro ao salvar')
 if(data.state)({state,user,users}=data)
 return true
}
function input(key,label,type='text',value='',attrs=''){
 return `<label>${label}<input name="${key}" type="${type}" value="${esc(value)}" ${type==='number'?'min="0" step="any"':''} ${attrs} required></label>`
}
function select(key,label,options){
 return `<label>${label}<select name="${key}" required>${options.map(([v,t])=>`<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></label>`
}
function login(){
 state=user=null;mode='sim';page='home';filter=''
 root.innerHTML=`<form id="login" class="box login">${brand}<h1>Acessar sistema</h1>${input('login','Usuário')+input('password','Senha','password')}<button class="primary">Entrar</button></form>`
}
const table=(heads,rows)=>`<div class="scroll"><table><thead><tr>${heads.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(x=>`<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>${rows.length?'':'<p class="muted">Sem registros neste período.</p>'}</div>`
const ordered=()=>[...state.events].sort((a,b)=>a.date.localeCompare(b.date)||a.id-b.id)
function ledger(i='',from='',to=''){
 const rows=[],balance={}
 for(const e of ordered())for(const [k,q] of Object.entries(e.delta)){
  if(i!==''&&k!==i)continue
  balance[k]=round((balance[k]||0)+q)
  if(from&&e.date<from||to&&e.date>to)continue
  rows.push([br(e.date),state.materials[k].name,kinds[e.type],e.doc||'—',e.recipe||e.note||'',e.user,fmt(q),fmt(balance[k])])
 }
 return rows
}
const cols=['Data','Material','Origem','Documento','Referência','Usuário','Variação (t)','Saldo (t)']
function home(){
 let missing=0,negative=0
 const cards=state.materials.map((m,i)=>{
  const {balance,produced,last}=summary(state,i)
  const known=last||state.events.some(e=>Object.hasOwn(e.delta,i))
  if(i<7&&!last)missing++
  if(balance<0)negative++
  const label=last?'Medição '+br(last.date):i<7?'Sem medição':'Comprado'
  return `<article><div class="line"><h2>${m.name}</h2><span class="tag ${!last&&i<7?'warn':''}">${label}</span></div>
  <div class="big ${balance<0?'bad':''}">${known?fmt(balance)+' t':'—'}</div>
  <small>${known&&m.density?fmt(balance/m.density)+' m³':known?'Saldo calculado':'Sem movimentação'}</small>
  ${m.made&&m.goal?`<progress max="${m.goal}" value="${produced}"></progress><small>Produção acumulada ${fmt(produced)} / ${fmt(m.goal)} t<br>Falta britar ${fmt(Math.max(0,m.goal-produced))} t</small>`:''}
  <div><button class="link" data-filter="${i}">Ver extrato →</button></div></article>`
 })
 const day=state.events.filter(e=>e.date===today())
 const total=types=>fmt(day.filter(e=>types.includes(e.type)).reduce((n,e)=>n+Object.values(e.delta).reduce((a,b)=>a+Math.abs(b),0),0))
 return `<div class="alert ${negative?'bad':'warn'}">${negative} saldo(s) negativo(s) · ${missing} agregado(s) sem medição · ${mode==='sim'?'Dados de teste':'Operação'}</div>
 <div class="grid">${[['Britagem estimada','shift'],['Saídas diretas','scale'],['Consumo das usinas','mix']].map(([l,t])=>`<article><small>${l} · hoje</small><h1>${total([t])} t</h1></article>`).join('')}</div>
 <h2>Agregados e areia</h2><div class="grid">${cards.slice(0,7).join('')}</div><h2>Outros insumos</h2><div class="grid">${cards.slice(7).join('')}</div>
 <article><h2>Últimos movimentos</h2>${table(cols,ledger().reverse().slice(0,6))}</article>`
}
function form(){
 const num=(k,l,v='')=>input(k,l,'number',v)
 const mat=select('i','Material',state.materials.map((m,i)=>[i,m.name]).filter(([i])=>page!=='buy'||i>=6))
 const qty=num('qty','Quantidade (t)'),doc=l=>input('doc',l),note=l=>input('note',l)
 const kg=state.materials.map((m,i)=>num('kg'+i,m.name+' (kg)',0)).join('')
 const fields={
 shift:doc('Código único do turno')+note('Britador, operador e motivo das paradas')+num('start','Horímetro inicial (h)')+num('end','Horímetro final (h)')+num('stop','Tempo em vazio contado (min)',0),
 load:mat+note('Monte e pá')+doc('Ticket da balança')+'<div><input id="count" aria-label="Conchadas" name="count" type="number" min="1" required value="0"><div class="line"><button id="minus" type="button">−1</button><button type="button" id="plus" class="primary">+1 conchada</button></div></div>',
 scale:mat+doc('Ticket')+note('Placa e destino')+num('qty','Peso líquido (t)'),
 buy:mat+doc('NF / série / item')+note('Fornecedor')+qty,
 mix:select('recipe','Traço e unidade',state.recipes.map((r,i)=>[i,r.name+' · '+r.unit]))+num('qty','Quantidade na unidade do traço')+doc('Ticket ou lote')+note('Frente de serviço'),
 config:mat+num('density','Densidade (t/m³)')+num('goal','Meta de produção (t)')+num('rate','Taxa de produção (t/h)'),
 survey:mat+num('volume','Volume total dos montes (m³)')+num('density','Densidade (t/m³)')+note('Responsável / observação'),
 recipe:input('name','Nome e versão')+select('unit','Unidade',[['t','t'],['m³','m³']])+kg,
 users:input('login','Usuário')+input('password','Senha (mín. 12 caracteres)','password')+select('role','Perfil',Object.keys(rights).map(x=>[x,x]))
 }
 if(page==='mix'&&!state.recipes.length)return '<article>Peça ao administrador que cadastre um traço em Novo traço.</article>'
 const label={load:'Fechar carregamento',survey:'Fechar material no dia',shift:'Salvar turno',users:'Cadastrar usuário',config:'Salvar parâmetros',recipe:'Cadastrar versão'}[page]||'Registrar lançamento'
 const history=state.events.filter(e=>e.type===page).reverse().map(e=>{
  const scale=page==='load'&&state.events.find(x=>x.type==='scale'&&x.doc===e.doc)
  return [br(e.date),e.doc||'',state.materials[e.i]?.name||e.recipe||'',e.note,e.user,e.count?e.count+(e.count===1?' concha · ':' conchas · ')+(scale?fmt(-scale.delta[e.i]/e.count)+' t/concha':'aguarda peso'):e.hours?fmt(e.hours)+' h':fmt(Object.values(e.delta).reduce((a,b)=>a+b,0))+' t']
 })
 return `<form class="box" id="entry"><div class="fields">${['users','config','recipe'].includes(page)?'':input('date','Data','date',today())}${fields[page]}</div><div id="preview" hidden></div><button class="primary">${label}</button></form><article>${page==='users'?table(['Usuário','Perfil'],users.map(x=>[x.login,x.role])):page==='recipe'?table(['Traço','Unidade','Dosagens em kg'],state.recipes.map(x=>[x.name,x.unit,Object.entries(x.kg).map(([i,v])=>state.materials[i].name+' '+fmt(v)).join(' • ')])):page==='config'?table(['Material','Densidade','Meta (t)','Taxa (t/h)'],state.materials.map(m=>[m.name,m.density,m.goal,m.rate])):table(['Data','Documento','Material / traço','Detalhes','Usuário','Resultado'],history)}</article>`
}
function adjustments(){
 const items=state.events.filter(e=>['scale','mix','buy','survey'].includes(e.type))
 if(!items.length)return ''
 return '<article><h2>Ajustar quantidades simuladas</h2>'+items.map(e=>{
  const r=state.recipes.find(x=>x.name===e.recipe)
  const value=e.volume??e.qty??Math.abs(e.delta[e.i])
  return `<div class="fields"><label>${br(e.date)} · ${esc(e.doc||'Medição')} · ${esc(r?.name||state.materials[e.i]?.name)} (${e.type==='survey'?'m³':r?.unit||'t'})<input id="qty${e.id}" type="number" step="any" min="0" value="${value}"></label><button data-adjust="${e.id}">Atualizar quantidade</button></div>`
 }).join('')+'</article>'
}
function render(){
 const admin=user.role==='admin'
 const nav=['home',...rights[user.role],'ledger',...(admin?['users',...(mode==='sim'?['sim']:[])]:[])]
 if(!nav.includes(page))page='home'
 const pages={home,ledger:()=>`<article class="box"><div class="fields">${select('filter','Material',[['','Todos'],...state.materials.map((m,i)=>[i,m.name])])+input('from','De','date')+input('to','Até','date')}</div><button id="export" class="blue">Exportar CSV</button><div id="rows"></div></article>`,
 sim:()=>`<article class="box"><h2>Base de testes</h2><p>Importar substitui a simulação compartilhada. O ambiente operacional permanece intacto.</p><div class="fields"><label>Cenário gerado da planilha<input type="file" accept=".json" id="file"></label></div><div class="line"><button id="import" class="primary">Carregar cenário</button><button id="undo">Desfazer último movimento</button><button id="reset">Limpar simulação</button></div></article>`}
 root.innerHTML=`<aside>${brand}<nav>${nav.map(k=>`${k==='scale'?'<small>Lançamentos</small>':k==='survey'?'<small>Controle</small>':''}<button data-page="${k}" class="${page===k?'active':''}"><svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" aria-hidden="true"><path d="${paths[k]}"/></svg>${names[k]}</button>`).join('')}</nav></aside>
 <main><header><div><b>Central de britagem</b><br><small>${br(today())} · ${esc(user.login)} / ${user.role}</small></div><div class="line"><select id="mode" aria-label="Ambiente"><option value="sim">Simulação</option><option value="real">Operação</option></select><button id="logout">Sair</button></div></header><section><div class="line"><h1>${names[page]}</h1><button id="refresh">Atualizar</button></div>${(pages[page]||form)()}</section></main>`
 if(page==='sim')$('section').insertAdjacentHTML('beforeend',adjustments())
 $('#mode').value=mode
 if(page==='ledger'){$('[name=filter]').value=filter;refreshRows()}
 if($('#entry'))preview(true)
}
function refreshRows(){
 filter=$('[name=filter]').value
 const rows=ledger(filter,$('[name=from]').value,$('[name=to]').value)
 $('#rows').innerHTML=table(cols,rows)
 return rows
}
function preview(init=false){
 const f=$('#entry'),d=Object.fromEntries(new FormData(f)),p=$('#preview')
 const m=state.materials[d.i]
 if(init&&['survey','config'].includes(page)){
  f.elements.density.value=m.density??''
  if(page==='config'){
   f.elements.goal.value=m.goal??0;f.elements.rate.value=m.rate??0
   f.elements.rate.disabled=f.elements.goal.disabled=!m.made
  }
 }
 let text=''
 if(page==='survey'){
  const q=summary(state,+d.i).balance,physical=d.volume*f.elements.density.value
  text='Saldo teórico '+fmt(q)+' t. '+(d.volume&&f.elements.density.value?'Medido '+fmt(physical)+' t · ajuste '+fmt(physical-q)+' t. ':'')+'Fechamento no fim do dia, somando todos os montes.'
 }
 if(page==='shift'){
  const h=d.end-d.start-d.stop/60
  text=fmt(h)+' h produtivas · '+state.materials.filter(x=>x.made).map(x=>x.name+' '+(x.rate?fmt(x.rate*h)+' t':'sem taxa')).join(' • ')
 }
 if(page==='mix')text='Baixa prevista · '+Object.entries(changes(state.recipes[d.recipe],d.qty)).map(([i,n])=>state.materials[i].name+' '+fmt(n)+' t').join(' • ')
 if(page==='load')text='A conchada calibra o peso. A saída é registrada pela balança.'
 if(page==='config')text='Taxas valem para os próximos lançamentos. Taxa zero exclui a fração da estimativa.'
 p.textContent=text;p.hidden=!text
}
root.oninput=e=>{if($('#entry'))preview(e.target.name==='i')}
root.onchange=async e=>{
 if(page==='ledger'&&e.target.name)refreshRows()
 if(e.target.id==='mode'){
  const old=mode
  mode=e.target.value
  try{if(await api('state')){page='home';render()}}catch(err){mode=old;e.target.value=old;say(err.message)}
 }
}
root.onsubmit=async e=>{
 e.preventDefault()
 const f=e.target,d=Object.fromEntries(new FormData(f))
 const button=f.querySelector('button.primary')
 button.disabled=true
 try{
  if(f.id==='login'){if(await api('login',d)&&await api('state'))render();return}
  if(page==='survey'&&!confirm('Confirmar o fechamento deste material até o fim do dia informado?'))return
  if(page==='recipe')d.kg=state.materials.map((_,i)=>+d['kg'+i])
  if(page==='config'&&d.rate===undefined){d.rate=0;d.goal=0}
  if(await (page==='users'?api('user',d):api('event',{entry:{...d,date:d.date||today(),type:page}}))){render();say('Registro salvo · '+(mode==='sim'?'Simulação':'Operação'))}
 }catch(err){say(err.message)}finally{button.disabled=false}
}
root.onclick=async e=>{
 const el=e.target.closest('button')
 if(!el)return
 const {id,dataset:t}=el
 try{
  if(t.page||t.filter!==undefined){filter=t.filter??'';page=t.page||'ledger';render();window.scrollTo(0,0)}
  if(t.adjust&&await api('adjust',{id:+t.adjust,qty:$('#qty'+t.adjust).value})){render();say('Simulação recalculada')}
  if(id==='refresh'&&await api('state'))render()
  if(id==='logout'){await api('logout');login()}
  if(id==='plus'||id==='minus')$('#count').value=Math.max(0,+$('#count').value+(id==='plus'?1:-1))
  if(id==='export'){
   const csv=[cols,...refreshRows()].map(row=>row.map(x=>{
    const v=String(x)
    return '"'+(/^[=+@\-\s]/.test(v)&&!/^-[0-9.]+(,[0-9]+)?$/.test(v)?"'":'')+v.replaceAll('"','""')+'"'
   }).join(';')).join('\r\n')
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}))
   a.download='extrato-'+mode+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  if(['import','reset','undo'].includes(id)){
   let data
   if(id==='import'){
    const file=$('#file').files[0];if(!file)return say('Selecione cenario.json')
    data=JSON.parse(await file.text())
   }
   if(confirm(el.textContent+' na base de testes compartilhada?')&&await api(id,{data})){page='home';render()}
  }
 }catch(err){say(err.message)}
}
api('state').then(ok=>{if(ok)render()}).catch(err=>{login();say(err.message)})
