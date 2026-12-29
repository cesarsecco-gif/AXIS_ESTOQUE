import {stockStatus,week,rights,kinds,roles,plants,reasons,reversible,today,summary,cover,age,changes,round,allowed,lists,equipmentKinds,materialKinds,listsOf,activeOf,aggregate,units,doses,demandStatus} from './core.mjs'
import {readXlsx,readCsv,writeXlsx,scaleRows} from './planilha.mjs'
import {mountMix} from './usinas.mjs'
let mixFilters={}
import {reports,build,sheet,monthStart,single} from './relatorios.mjs'
const $=s=>document.querySelector(s)
const root=$('#root')
const fmt=n=>Number(n).toLocaleString('pt-BR',{maximumFractionDigits:3})
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const br=d=>d.split('-').reverse().join('/')
const brand=`<div class="brand"><img class="logo" src="/marca/logo-claro.png" alt="AXIS Planejamento &amp; Consultoria"><span class="brand-sep"></span><span>Estoque</span></div>`
// Grupos do menu: o que aumenta o estoque e o que baixa (Conchadas ficam com a Balança, que é quem baixa as cargas).
const groups={Entradas:['shift','buy'],Saídas:['scale','load','mix']}
const names={home:'Painel de estoque',...kinds,load:'Carga por conchadas',survey:'Inventário e topografia',ledger:'Extrato',reports:'Relatórios',users:'Usuários',backup:'Backup e reset',password:'Minha senha'}
const paths={home:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',shift:'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 6v6l4 2',load:'M2 6h12v10H2z M14 9h5l3 4v3h-8M5 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0M15 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0',scale:'M12 3v18M6 21h12M2 6h20M6 6l-4 9h8zM18 6l-4 9h8z',mix:'M3 21V4h4v9l7-5v5l7-5v13z',buy:'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',survey:'M2 20 9 6l5 8 3-5 5 11z',ledger:'M3 5h18M3 12h18M3 19h18',reports:'M4 20V10M10 20V4M16 20v-7M22 20H2',demand:'M4 21V4h13l-2 4 2 4H4',config:'M3 6h18M3 17h18M7 3v6M17 14v6',recipe:'M12 3v18M3 12h18',register:'M4 4h16v4H4zM4 10h16v4H4zM4 16h16v4H4z',users:'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 21a8 8 0 0 1 16 0',backup:'M4 5c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',password:'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4'}
let state,user,users,page='home',filter='',timer,pending=null,report={kind:'daily',from:'',to:''}
function say(msg){const n=$('#notice');n.hidden=false;n.textContent=msg;clearTimeout(timer);timer=setTimeout(()=>n.hidden=true,5000)}
async function api(url,body={}){
 const res=await fetch('/'+url,{method:'POST',headers:{'Content-Type':'application/json','X-Axis':'1'},body:JSON.stringify({...body,mode:"real",rev:state?.rev})})
 const data=await res.json()
 if(res.status===401&&url!=='login'){login();return false}
 if(!res.ok)throw Error(data.error||'Erro ao salvar')
 if(data.state)({state,user,users}=data)
 return true
}
const guides={
 load:'Conte quantas vezes a pá despeja material no caminhão. O relatório “Conchadas por pá” divide o peso líquido pelo total de conchadas. Por exemplo, 28 t em 4 conchadas dão 7 t por conchada. Só a balança dá baixa no estoque.',
 survey:'Use o levantamento topográfico para conferir o estoque físico. O app recebe o volume já medido e calcula o peso. Por exemplo, 100 m³ × 1,5 t/m³ = 150 t. Registre todos os movimentos do dia antes de fechar o material.',
 scale:'Registre a saída do material em toneladas. Se já importou a pesagem pelo Excel, confira o extrato antes de lançar manualmente.',
 shift:'Informe as leituras do britador. As horas produtivas e as taxas cadastradas estimam a produção de cada material. Se a pá contou as conchadas da bica para o monte, informe-as: o material contado usa a contagem no lugar da taxa.',
 buy:'Registre cada item recebido para somar a quantidade ao estoque e acompanhar o custo por fornecedor.',
 mix:'Escolha a versão do traço usada na produção. Confira a baixa prevista de cada insumo antes de salvar.',
 recipe:'Informe quantos quilos de cada insumo são necessários para produzir 1 t ou 1 m³ da mistura. Deixe zero nos materiais que não entram no traço.',
 config:'Defina o estoque mínimo, a conversão de volume em peso e a meta de cada material. Nos produzidos na britagem, a meta avança com os turnos. Nos adquiridos de terceiros, avança com as compras lançadas em Insumos.',
 demand:'Cadastre o que falta executar de cada serviço. O sistema calcula os materiais pelo traço e abate a demanda conforme a produção é lançada em Usinas. Para corrigir, use Editar na lista.',
 register:'Cadastre os itens que a equipe vai selecionar nos lançamentos. Confira os nomes existentes antes de salvar.'
}
const hints={
 load:{date:'Dia em que o caminhão foi carregado.',i:'Use o mesmo material informado na balança.',note:'Identifique a máquina que carregou o caminhão.',doc:'Copie o número do ticket, inclusive os zeros iniciais. O peso aparece no relatório após a pesagem.'},
 survey:{date:'Data da medição. O fechamento bloqueia novos movimentos desse material até o fim desse dia.',i:'Faça um fechamento por material.',volume:'Some os volumes de todos os montes deste material, em metros cúbicos.',density:'Confira a densidade com a Engenharia. O valor será usado nas próximas medições.',note:'Identifique quem mediu e a referência do levantamento.'},
 scale:{doc:'Use o mesmo número registrado no carregamento.',gross:'Peso do caminhão carregado.',tare:'Peso do caminhão vazio.',qty:'Peso do material, igual ao bruto menos a tara.'},
 shift:{cost:'Some os gastos deste turno, como combustível e mão de obra. Deixe em branco se ainda não souber o total. Zero indica turno sem custo.',start:'Leitura no início do turno.',end:'Leitura no fim do turno, em horas acumuladas.'},
 buy:{doc:'Combine número, série e item para identificar a entrada.',price:'Informe o valor de uma tonelada. Se desconhecido, deixe em branco.'},
 mix:{qty:'Informe a produção total em toneladas ou metros cúbicos, conforme o traço.'},
 demand:{name:'Repita um nome existente para atualizar o serviço.',item:'Escolha um traço ou, para material aplicado sem passar por usina, o próprio material.',qty:'Na unidade do traço, ou em toneladas para material direto. Inclua a perda, se quiser considerá-la.',from:'Lançamentos a partir desta data abatem a demanda.',front:'Só para material direto. Em branco, contam todas as saídas do material pela Balança.'},
 recipe:{unit:'Use m² para tratamento superficial, somando todas as camadas.'},
 config:{minimum:'Avise quando o saldo atingir este valor ou ficar abaixo dele. Zero desativa o limite em toneladas.',density:'Peso de um metro cúbico do material, em toneladas.',goal:'Total que se pretende produzir ou, no material de terceiros, receber. Zero retira a meta.',rate:'Toneladas produzidas por hora produtiva. Só para material da britagem.'}
}
function hint(key){
 const text=hints[page]?.[key]
 return text?`<small class="muted field-hint">${text}</small>`:''
}
function input(key,label,type='text',value='',attrs='',required=true){
 return `<label>${label}<input name="${key}" type="${type}" value="${esc(value)}" ${type==='number'?'min="0" step="any"':''} ${attrs} ${required?'required':''}>${hint(key)}</label>`
}
function select(key,label,options){
 return `<label>${label}<select name="${key}" required>${options.map(([v,t])=>`<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select>${hint(key)}</label>`
}
function login(){
 mixFilters={}
 state=user=null;page='home';filter='';pending=null
 root.innerHTML=`<div class="entrada"><div class="painel"><canvas id="topo" aria-hidden="true"></canvas><img class="logo" src="/marca/logo-claro.png" alt="AXIS Planejamento &amp; Consultoria"><div><div class="estaca">Axis · Estoque</div><h2>Produção, estoque e <em>saídas</em> da britagem.</h2><p class="lead">Turnos, cargas, balança e usinas lançados no mesmo lugar, com o saldo de cada material sempre à vista.</p></div><div class="fatos"><div><b>Britagem</b><span>produção por turno</span></div><div><b>Usinas</b><span>asfalto e solos</span></div><div><b>Estoque</b><span>saldo e inventário</span></div></div></div>
 <div class="form-lado"><form id="login" class="login"><h1>Acessar sistema</h1><p class="muted">Entre com o usuário e a senha que o administrador cadastrou.</p>${input('login','Usuário')+input('password','Senha','password')}<button class="primary">Entrar <span aria-hidden="true">→</span></button></form></div></div>`
 contours()
}
// Fundo do painel de entrada: curvas de nível e eixo com estacas, como no Axis Orça.
function contours(){
 const cv=$('#topo');if(!cv?.getContext)return
 const ctx=cv.getContext('2d'),r=cv.getBoundingClientRect(),d=devicePixelRatio||1
 if(!r.width)return
 cv.width=r.width*d;cv.height=r.height*d;ctx.setTransform(d,0,0,d,0,0)
 const W=r.width,H=r.height
 for(let k=0;k<16;k++){
  ctx.beginPath()
  for(let x=-10;x<=W+10;x+=6){const y=H*.12+k*(H/15)+Math.sin(x/140+k*.45)*22+Math.sin(x/57+k)*6;x<0?ctx.moveTo(x,y):ctx.lineTo(x,y)}
  ctx.strokeStyle=k%5===0?'rgba(217,200,180,.20)':'rgba(150,185,215,.08)';ctx.lineWidth=k%5===0?1.2:1;ctx.stroke()
 }
 const pts=[];for(let t=0;t<=1.0001;t+=.01)pts.push([W*(.15+.95*t),H*(1.02-.75*t)+Math.sin(t*5)*30])
 ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p))
 ctx.strokeStyle='rgba(217,200,180,.55)';ctx.lineWidth=1.4;ctx.setLineDash([10,7]);ctx.stroke();ctx.setLineDash([])
 ctx.font='500 10px "JetBrains Mono",monospace';ctx.fillStyle='rgba(217,200,180,.6)'
 if(W>=600)[34,52,70,88].forEach((i,n)=>{
  const [p,q]=[pts[i],pts[i+1]],a=Math.atan2(q[1]-p[1],q[0]-p[0])+Math.PI/2
  ctx.beginPath();ctx.moveTo(p[0]-Math.cos(a)*7,p[1]-Math.sin(a)*7);ctx.lineTo(p[0]+Math.cos(a)*7,p[1]+Math.sin(a)*7)
  ctx.strokeStyle='rgba(217,200,180,.7)';ctx.lineWidth=1.2;ctx.stroke();ctx.fillText('EST '+(120+n*20)+'+00',p[0]+10,p[1]+4)
 })
}
addEventListener('resize',contours)
const cell=x=>x&&typeof x==='object'?x.html:esc(x)
const table=(heads,rows,cls='')=>`<div class="scroll"><table class="${cls}"><thead><tr>${heads.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(x=>`<td>${cell(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>${rows.length?'':'<p class="muted">Sem registros neste período.</p>'}</div>`
const ordered=()=>[...state.events].sort((a,b)=>a.date.localeCompare(b.date)||a.id-b.id)
const origin=e=>e.type==='reversal'?'Estorno · '+kinds[e.of]:kinds[e.type]+(e.reversedBy?' (estornado)':'')
function ledger(i='',from='',to=''){
 const rows=[],balance={}
 for(const e of ordered())for(const [k,q] of Object.entries(e.delta)){
  if(i!==''&&k!==i)continue
  balance[k]=round((balance[k]||0)+q)
  if(from&&e.date<from||to&&e.date>to)continue
  rows.push({date:e.date,material:state.materials[k].name,origin:origin(e),doc:e.doc||'',ref:e.recipe||e.note||'',user:e.user,q,balance:balance[k]})
 }
 return rows
}
const cols=['Data','Material','Origem','Documento','Referência','Usuário','Variação (t)','Saldo (t)']
const show=r=>[br(r.date),r.material,r.origin,r.doc||'—',r.ref,r.user,fmt(r.q),fmt(r.balance)]
function firstSteps(){
 const link=k=>rights[user.role].includes(k)||['ledger','reports'].includes(k)
  ?`<button type="button" class="link" data-page="${k}">${names[k]}</button>`
  :`<strong>${names[k]}</strong>`
 return `<details class="box no-print">
 <summary class="guide-summary"><strong>Primeiros passos</strong> · Do inventário ao fechamento mensal</summary>
 <p>Todos os lançamentos afetam a operação. Os atalhos seguem seu perfil.</p>
 <ol class="guide-list">
 <li><b>Prepare a obra.</b> Confira materiais, máquinas e destinos em ${link('register')}. Defina densidades e taxas em ${link('config')}.</li>
 <li><b>Informe a demanda.</b> Em ${link('demand')}, cadastre a quantidade a executar de cada serviço, depois de cadastrar os traços em ${link('recipe')}. O painel passa a mostrar o que falta britar ou comprar.</li>
 <li><b>Abra o estoque.</b> Em ${link('survey')}, informe o volume medido pela topografia e a densidade de cada material. A medição fecha o dia escolhido. Registre os próximos movimentos em datas posteriores.</li>
 <li><b>Registre as entradas.</b> Informe as horas do britador em ${link('shift')} e as compras recebidas em ${link('buy')}.</li>
 <li><b>Acompanhe as saídas.</b> Em ${link('load')}, conte as descargas da pá. Use o mesmo ticket na ${link('scale')}, que desconta o peso líquido do estoque.</li>
 <li><b>Registre a produção da usina.</b> Cadastre a dosagem em ${link('recipe')}. Em ${link('mix')}, selecione o traço e informe a produção para descontar os insumos.</li>
 <li><b>Confira o mês.</b> Revise os lançamentos no ${link('ledger')} antes de fechar uma nova medição. Em ${link('reports')}, consulte o fechamento entre inventários para conferir as diferenças.</li>
 </ol></details>`
}

function trends(){
 const rows=week(state)
 const series=[['shift','Britagem estimada'],['scale','Saídas diretas'],['mix','Consumo das usinas']]
 const peak=Math.max(1,...rows.flatMap(r=>series.map(([k])=>r[k])))
 return `<h2>Movimentação · últimos 7 dias</h2>
 <div class="grid">${series.map(([k,title])=>`<article class="trend ${k}">
 <h2>${title}</h2><strong>${fmt(rows.at(-1)[k])} t hoje</strong>
 <p class="muted">${fmt(rows.reduce((n,r)=>n+r[k],0))} t em 7 dias</p>
 ${rows.map(r=>`<div class="daybar"><small>${br(r.date).slice(0,5)}</small><svg aria-hidden="true"><rect width="${100*r[k]/peak}%" height="8" rx="4"/></svg><b>${fmt(r[k])} t</b></div>`).join('')}
 </article>`).join('')}</div>`
}

// Com demanda da obra, o cartão mostra a necessidade calculada no lugar da meta digitada.
function needed(x,m){
 if(!x)return ''
 if(!x.need)return '<small>Demanda da obra concluída</small>'
 return `<progress max="${x.need}" value="${Math.max(0,Math.min(x.stock,x.need))}"></progress><small>Necessidade da obra ${fmt(x.need)} t<br>${x.lack?(m.made?'Falta britar ':'Falta comprar ')+fmt(x.lack)+' t':'Estoque cobre a necessidade'}</small>`
}
function siteCards(services){
 if(!services.length)return ''
 return `<div class="line"><h2>Demanda da obra</h2>${rights[user.role].includes('demand')?'<button class="link" data-page="demand">Editar demanda →</button>':''}</div><div class="grid">${services.map(d=>`<article><h2>${esc(d.name)}</h2><div class="big">${fmt(d.left)} ${d.unit}</div><small>Falta executar</small><progress max="${d.qty}" value="${d.done}"></progress><small>Executado ${fmt(d.done)} / ${fmt(d.qty)} ${d.unit}</small></article>`).join('')}</div>`
}
function demandList(){
 const {services,materials}=demandStatus(state),off=(state.demands||[]).filter(d=>d.active===false)
 const buttons=d=>({html:`<button class="link" data-demand="${esc(d.name)}">Editar</button> <button class="link" data-demand-toggle="${esc(d.name)}" data-on="${d.active===false?1:''}">${d.active===false?'Reativar':'Desativar'}</button>`})
 const what=d=>d.recipe||state.materials[d.i].name+(d.front?' · '+d.front:'')
 return '<h2>Serviços</h2>'+table(['Serviço','Traço ou material','Início','Demanda','Executado','Falta executar',''],[...services.map(d=>[d.name,what(d),br(d.from),fmt(d.qty)+' '+d.unit,fmt(d.done),fmt(d.left),buttons(d)]),...off.map(d=>[d.name+' (desativado)',what(d),br(d.from),fmt(d.qty)+' '+d.unit,'—','—',buttons(d)])])
 +'<h2>Materiais necessários</h2>'+table(['Material','Necessidade (t)','Estoque (t)','Falta britar ou comprar (t)'],materials.map(x=>[state.materials[x.i].name,fmt(x.need),fmt(x.stock),fmt(x.lack)]))
}

function home(){
 const alerts=[],unmeasured=[],site=demandStatus(state)
 const cards=state.materials.map((m,i)=>{
  const {balance,produced,received,last}=summary(state,i),done=m.made?produced:received
  const known=last||state.events.some(e=>Object.hasOwn(e.delta,i))
  const days=cover(state,i),old=last&&age(last.date)>7
  const agg=aggregate(m,i)
  if(m.active===false&&!known)return null
  if(agg&&!last&&m.active!==false)unmeasured.push(m.name)
  if(old)alerts.push(['warn',m.name+': última medição em '+br(last.date)])
  const minimum=m.active===false?0:m.minimum??0
  const [tone,status]=stockStatus(balance,days,minimum)
  if(balance<0)alerts.push(['bad','Saldo de '+m.name+' negativo'])
  else if(minimum&&balance<=minimum)alerts.push(['bad',m.name+' · repor estoque · saldo '+fmt(balance)+' t · mínimo '+fmt(minimum)+' t'])
  else if(tone==='bad'||tone==='warn')alerts.push([tone,m.name+' · '+Math.floor(days)+' dia(s) de estoque'])
  const label=last?(old?'Atrasada ':'Em dia ')+br(last.date):agg?'Sem medição':'Comprado'
  return {agg,tone,html:`<article><div class="line"><h2>${esc(m.name)}${m.active===false?' <small>(desativado)</small>':''}</h2><span class="tag ${(!last&&agg)||old?'warn':''}">${label}</span></div>
  <div class="big ${balance<0?'bad':''}">${known||minimum?fmt(balance)+' t':'—'}</div>
  <small>${known&&m.density?fmt(balance/m.density)+' m³':known?'Saldo calculado':'Sem movimentação'}${days!==null?' · '+fmt(Math.floor(days))+' dias de estoque':''}</small>
  <p><span class="tag ${tone}">${status}</span> ${minimum?`<small>Mínimo ${fmt(minimum)} t</small>`:''}</p>
  ${needed(site.materials.find(x=>x.i===i),m)||(m.goal?`<progress max="${m.goal}" value="${done}"></progress><small>${m.made?'Produção acumulada':'Recebido acumulado'} ${fmt(done)} / ${fmt(m.goal)} t<br>${m.made?'Falta britar':'Falta receber'} ${fmt(Math.max(0,m.goal-done))} t</small>`:'')}
  <div><button class="link" data-filter="${i}">Ver extrato →</button></div></article>`}
 }).filter(Boolean)
 if(unmeasured.length)alerts.unshift(['warn','Sem medição topográfica: '+unmeasured.join(', ')])
 const order={bad:0,warn:1,ok:2,neutral:3}
 cards.sort((a,b)=>order[a.tone]-order[b.tone])
 const head=`<div class="alert">Operação${alerts.length?'':' · sem alertas'}</div>`
 return head+(alerts.length?`<ul class="alerts">${alerts.map(([c,t])=>`<li class="${c}">${esc(t)}</li>`).join('')}</ul>`:'')+`
 ${siteCards(site.services)}
 ${trends()}
 <article><div class="line"><h2>Autonomia e reposição</h2>${rights[user.role].includes('config')?'<button class="link" data-page="config">Definir mínimos →</button>':''}</div>
 <p class="muted">Estimativa pela média de saídas e consumo dos últimos 14 dias. O mínimo em toneladas tem prioridade.</p>
 <div class="risk-key"><span class="tag bad">Crítico · menos de 3 dias</span><span class="tag warn">Atenção · 3 a menos de 7</span><span class="tag">Normal · 7 dias ou mais</span><span class="tag neutral">Sem consumo</span></div></article>
 <h2>Agregados e areia</h2><div class="grid">${cards.filter(c=>c.agg).map(c=>c.html).join('')}</div><h2>Outros insumos</h2><div class="grid">${cards.filter(c=>!c.agg).map(c=>c.html).join('')}</div>
 <article><h2>Últimos movimentos</h2>${table(cols,ledger().reverse().slice(0,6).map(show))}</article>`
}
const canReverse=()=>rights[user.role].includes('reversal')
// Linha de conchadas da bica: material, conchadas, t/concha e, se houver, horímetro da correia.
function pileRow(){
 const made=state.materials.map((m,i)=>[i,m]).filter(([,m])=>m.made&&m.active!==false)
 return `<div class="pile">${select('pileI','Material',made.map(([i,m])=>[i,m.name]))}<label>Conchadas<input name="pileCount" type="number" min="1" step="1" required></label><label>t por concha<input name="pileUnit" type="number" min="0.01" max="50" step="any" required></label><label>Correia inicial (h)<input name="pileStart" type="number" min="0" step="any"></label><label>Correia final (h)<input name="pileEnd" type="number" min="0" step="any"></label><button type="button" class="link" data-remove-pile>Remover</button></div>`
}
// Média de t por concha das cargas já pesadas (conchadas pelo ticket da balança).
function calib(i){
 let t=0,c=0
 for(const e of state.events)if(e.type==='load'&&!e.reversedBy&&e.i===+i){
  const w=state.events.find(x=>x.type==='scale'&&!x.reversedBy&&x.doc===e.doc)
  if(w){t+=-w.delta[e.i];c+=e.count}
 }
 return c?round(t/c):null
}
function piles(f){
 const g=k=>[...f.querySelectorAll(`[name=${k}]`)].map(x=>x.value)
 const i=g('pileI'),count=g('pileCount'),unit=g('pileUnit'),start=g('pileStart'),end=g('pileEnd')
 return i.map((x,n)=>({i:x,count:count[n],unit:unit[n],start:start[n],end:end[n]}))
}
function stopRow(p={}){
 return `<div class="stop"><label>Início<input name="stopFrom" type="time" value="${esc(p.from||'')}" required></label><label>Fim<input name="stopTo" type="time" value="${esc(p.to||'')}" required></label>${select('stopReason','Motivo',reasons.map(r=>[r,r]))}<button type="button" class="link" data-remove-stop>Remover</button></div>`
}
function scaleImport(){
 const box=`<article class="box"><h2>Importar Excel da balança</h2><p class="muted">Aceita .xlsx ou .csv com colunas Data, Ticket, Material, Placa, Destino, Bruto, Tara e Líquido. Usinados não entram aqui.</p><div class="fields"><label>Arquivo<input type="file" id="scaleFile" accept=".xlsx,.csv"></label><label>Unidade do peso<select id="scaleUnit"><option value="auto">Detectar</option><option value="kg">kg</option><option value="t">t</option></select></label></div><button id="scalePreview" class="blue">Pré-visualizar</button>`
 if(!pending)return box+'</article>'
 const ok=pending.rows.filter(r=>!r.errors.length),bad=pending.rows.length-ok.length
 const rows=pending.rows.map(({entry:e,errors})=>[e.line,e.date?br(e.date):'—',e.doc,e.material,e.plate,e.note,e.gross??'',e.tare??'',fmt(e.qty||0),{html:errors.length?`<span class="tag bad">${esc(errors.join(' · '))}</span>`:'<span class="tag">OK</span>'}])
 return box+`<p class="alert ${bad?'warn':''}">${pending.rows.length} tickets · ${ok.length} válidos · ${bad} com erro · pesos lidos em ${pending.unit}</p>${table(['Linha','Data','Ticket','Material','Placa','Destino','Bruto (t)','Tara (t)','Líquido (t)','Situação'],rows)}<div class="line"><button id="scaleConfirm" class="primary" ${ok.length?'':'disabled'}>Confirmar importação de ${ok.length} ticket(s)</button><button id="scaleCancel">Cancelar</button></div></article>`
}
function form(){
 const num=(k,l,v='')=>input(k,l,'number',v)
 const mat=select('i','Material',state.materials.map((m,i)=>[i,m.name]).filter(([i])=>state.materials[i].active!==false&&(page!=='buy'||!state.materials[i].made)))
 // Com itens ativos no cadastro, o campo vira lista; sem cadastro, segue texto livre como antes.
 const pick=(label,list,kind)=>{const items=activeOf(state,list,kind);return items.length?select('note',label,items.map(x=>[x.name,x.name])):input('note',label)}
 const qty=num('qty','Quantidade (t)'),doc=l=>input('doc',l),note=l=>input('note',l)
 const kg=state.materials.map((m,i)=>num('kg'+i,m.name+' (kg)',0)).join('')
 const recipes=state.recipes.map((r,i)=>[i,r]).filter(([,r])=>allowed(user,r))
 const fields={
 shift:doc('Código único do turno')+pick('Britador','equipment','Britador')+num('start','Horímetro inicial (h)')+num('end','Horímetro final (h)')+input('cost','Custo total do turno (R$, opcional)','number','','max="100000000"',false)+`<div class="wide"><b>Paradas com horímetro rodando</b><p class="muted">Descontadas das horas produtivas.</p><div id="stops"></div><button type="button" id="addStop">+ Adicionar parada</button></div><div class="wide"><b>Conchadas da bica (opcional)</b><p class="muted">Viagens da pá da bica da correia para o monte. O material contado entra como conchadas × t por concha, no lugar da taxa × horas. Com o horímetro da correia, o sistema calcula a produção horária.</p><div id="piles"></div><button type="button" id="addPile">+ Adicionar material contado</button></div>`,
 load:mat+pick('Pá carregadeira','equipment','Pá carregadeira')+doc('Ticket da balança')+'<div><label for="count">Total de conchadas</label><input id="count" aria-label="Conchadas" name="count" type="number" min="1" required value="0"><div class="line"><button id="minus" type="button">−1</button><button type="button" id="plus" class="primary">+1 conchada</button></div></div>',
 scale:mat+doc('Ticket')+input('plate','Placa','text','','',false)+pick('Destino / frente','fronts')+input('gross','Bruto (t)','number','','min="0" step="any"',false)+input('tare','Tara (t)','number','','min="0" step="any"',false)+num('qty','Peso líquido (t)'),
 buy:mat+doc('NF / série / item')+pick('Fornecedor','suppliers')+qty+input('price','Preço unitário (R$/t, opcional)','number','','min="0" step="any"',false),
 mix:select('recipe','Traço e usina',recipes.map(([i,r])=>[i,r.name+' · '+r.unit+(r.plant?' · '+plants[r.plant]:'')]))+num('qty','Quantidade na unidade do traço')+doc('Ticket ou lote')+pick('Frente de serviço','fronts'),
 register:select('list','Cadastro',Object.entries(lists))+input('name','Nome')+'<label id="kindBox">Tipo<select name="kind"></select></label><label class="check"><input type="checkbox" name="active" checked> Ativo</label>',
 demand:input('name','Serviço')+select('item','Traço ou material direto',[...state.recipes.map((r,i)=>['r'+i,r.name+' · '+r.unit]),...state.materials.map((m,i)=>['m'+i,m.name+' · direto, pela Balança']).filter((_,i)=>state.materials[i].active!==false)])+num('qty','Quantidade a executar')+input('from','Início da contagem','date',today())+input('front','Destino / frente (opcional)','text','','list="frontList"',false)+`<datalist id="frontList">${activeOf(state,'fronts').map(x=>`<option value="${esc(x.name)}">`).join('')}</datalist>`+(state.recipes.length>1?`<details class="wide"><summary>Outros traços que também abatem este serviço</summary><p class="muted">Marque versões anteriores ou alternativas do traço. A necessidade usa o traço escolhido acima.</p>${state.recipes.map((r,i)=>`<label class="check"><input type="checkbox" name="also" value="${i}"> ${esc(r.name)} · ${r.unit}</label>`).join('')}</details>`:''),
 config:mat+num('minimum','Estoque mínimo (t)',0)+num('density','Densidade (t/m³)')+num('goal','Meta (t)')+num('rate','Taxa de produção (t/h)'),
 survey:mat+num('volume','Volume total dos montes (m³)')+num('density','Densidade (t/m³)')+note('Responsável / observação'),
 recipe:input('name','Nome e versão')+select('unit','Unidade',units.map(u=>[u,u]))+select('plant','Usina',Object.entries(plants))+'<label class="check"><input type="checkbox" name="weighed"> Agregados passam pela balança (só Aplicação em pista). A baixa deles vem do ticket.</label>'+kg,
 users:input('login','Usuário (a-z, 0-9, ponto, hífen)')+select('role','Perfil',Object.entries(roles))+input('password','Senha (obrigatória ao cadastrar; em branco mantém a atual)','password','','minlength="12" autocomplete="new-password"',false)+`<fieldset><legend>Usinas do operador (em branco = todas)</legend>${Object.entries(plants).map(([k,v])=>`<label class="check"><input type="checkbox" name="plants" value="${k}"> ${v}</label>`).join('')}</fieldset><label class="check"><input type="checkbox" name="active" checked> Ativo</label>`,
 password:input('old','Senha atual','password','','autocomplete="current-password"')+input('password','Nova senha (12 a 128 caracteres)','password','','minlength="12" autocomplete="new-password"')+input('confirm','Repita a nova senha','password','','minlength="12" autocomplete="new-password"')
 }
 if(page==='mix'&&!recipes.length)return '<article>Peça à engenharia que cadastre um traço da sua usina em Novo traço.</article>'
 const label={load:'Salvar contagem',survey:'Confirmar inventário do dia',shift:'Salvar turno',users:'Salvar usuário',password:'Trocar senha',demand:'Salvar demanda',config:'Salvar parâmetros',recipe:'Cadastrar versão',register:'Salvar cadastro'}[page]||'Registrar lançamento'
 const action=e=>e.reversedBy?{html:'<span class="tag warn">Estornado</span>'}:canReverse()&&reversible.includes(e.type)?{html:`<button class="link" data-reverse="${e.id}">Estornar</button>`}:''
 const history=page==='mix'?[]:state.events.filter(e=>e.type===page).reverse().map(e=>{
  const scale=page==='load'&&state.events.find(x=>x.type==='scale'&&!x.reversedBy&&x.doc===e.doc)
  const result=e.count?e.count+(e.count===1?' concha · ':' conchas · ')+(scale?fmt(-scale.delta[e.i]/e.count)+' t/concha':'aguarda peso'):e.hours?fmt(e.hours)+' h'+(e.stops?.length?' · '+e.stops.length+' parada(s)':'')+(e.piles?.length?' · '+e.piles.map(p=>state.materials[p.i].name+' '+fmt(p.tons)+' t por conchadas').join(', '):''):fmt(Object.values(e.delta).reduce((a,b)=>a+b,0))+' t'
  return [br(e.date),e.doc||'',state.materials[e.i]?.name||e.recipe||'',[e.plate,e.note,e.value!==undefined?'R$ '+e.value.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):''].filter(Boolean).join(' · '),e.user,result,action(e)]
 })
 const side=page==='users'?table(['Usuário','Perfil','Usinas','Situação',''],users.map(x=>[x.login,roles[x.role]||x.role,x.plants.map(p=>plants[p]).join(', ')||(x.role==='usina'?'Todas':'—'),x.active?'Ativo':'Desativado',{html:`<button class="link" data-edit="${esc(x.login)}">Editar</button>`}]))
  :page==='recipe'?table(['Traço','Unidade','Usina','Dosagens em kg'],state.recipes.map(x=>[x.name,x.unit,plants[x.plant]||'—',Object.entries(x.kg).map(([i,v])=>state.materials[i].name+' '+fmt(v)).join(' • ')]))
  :page==='config'?table(['Material','Mínimo (t)','Densidade','Meta (t)','Taxa (t/h)'],state.materials.map(m=>[m.name,m.minimum??0,m.density,m.goal,m.rate]))
  :page==='register'?registry()
  :page==='demand'?demandList()
  :page==='mix'?'<div id="mixDashboard"></div>'
  :page==='password'?'<p class="muted">A troca encerra as outras sessões abertas com o seu usuário.</p>'
  :table(['Data','Documento','Material / traço','Detalhes','Usuário','Resultado',''],history)
 return (page==='scale'?scaleImport():'')+`<form class="box" id="entry">${guides[page]?`<p class="muted">${guides[page]}</p>`:""}<div class="fields">${['users','config','recipe','register','demand','password'].includes(page)?'':input('date','Data','date',today())}${fields[page]}</div><div id="preview" hidden></div><button class="primary">${label}</button></form><article>${side}</article>`
}
function registry(){
 const rows=[]
 for(const [k,label] of Object.entries(lists)){
  const items=k==='materials'?state.materials.map((m,i)=>({name:m.name,kind:materialKinds[m.kind]||(i<6?materialKinds.made:i===6?materialKinds.aggregate:materialKinds.input),active:m.active!==false})):listsOf(state)[k]
  for(const x of items)rows.push([label,x.name,x.kind||'—',x.active===false?'Desativado':'Ativo',{html:`<button class="link" data-toggle="${esc(JSON.stringify([k,x.name,x.kind||'',x.active===false]))}">${x.active===false?'Reativar':'Desativar'}</button>`}])
 }
 return '<p class="muted">Itens ativos aparecem como lista nos lançamentos. Nada é apagado: desative o que não for mais usado. Materiais novos entram no fim da lista.</p>'+table(['Cadastro','Nome','Tipo','Situação',''],rows)
}
const kindsOfCopy={reset:'Antes de zerar a base',auto:'Automático',manual:'Manual',restauracao:'Antes da restauração'}
const size=n=>n<1048576?fmt(Math.max(1,Math.round(n/1024)))+' KB':fmt(Math.round(n/104857.6)/10)+' MB'
function backupPage(){
 return `<article class="box"><h2>Baixar cópia da base</h2><p class="muted">O arquivo traz Operação e os usuários (com as senhas protegidas). Guarde-o fora da VPS, em local de acesso restrito.</p><button id="backupNow" class="primary">Gerar e baixar backup agora</button></article>
 <article><h2>Cópias guardadas no servidor</h2><p class="muted" id="backupInfo">Carregando…</p><div id="backups"></div></article>
 <article class="box"><h2>Restaurar a partir de um backup</h2><p class="muted">Substitui toda a base em uso (Operação e usuários) pelo conteúdo do arquivo. Antes, o sistema guarda automaticamente uma cópia da base atual. Todos os usuários precisarão entrar de novo.</p><div class="fields"><label>Arquivo de backup (.db)<input type="file" id="restoreFile" accept=".db"></label></div><button id="restore" class="blue">Restaurar base</button></article>
 <article class="box"><details><summary class="guide-summary"><strong>Zerar banco de dados</strong></summary>
 <p class="alert bad">Apaga todos os lançamentos, saldos, inventários, traços, cadastros e parâmetros. O catálogo volta ao padrão. Todos serão desconectados.</p>
 <p>Usuários, senhas e backups são mantidos. Antes de zerar, o sistema cria uma cópia no servidor. Para recuperar os dados, restaure essa cópia.</p>
 <form id="clearOperation" autocomplete="off"><div class="fields">
 <label>Senha do administrador atual<input type="password" name="password" autocomplete="current-password" required></label>
 <label>Digite ZERAR BASE<input name="confirmation" pattern="ZERAR BASE" required autocomplete="off"></label>
 </div><button class="primary bad" type="submit">Zerar banco de dados</button></form></details></article>`
}
async function loadBackups(){
 try{
  const res=await fetch('/backups',{method:'POST',headers:{'Content-Type':'application/json','X-Axis':'1'},body:'{}'})
  if(res.status===401)return login()
  const data=await res.json()
  if(!res.ok)throw Error(data.error)
  if(page!=='backup')return
  $('#backupInfo').textContent=(data.hours>0?'Backup automático a cada '+fmt(data.hours)+' h, ':'Backup automático desligado (BACKUP_HOURS=0), ')+'mantendo as '+data.keep+' cópias mais recentes de cada tipo em /app/data/backups. Elas ficam no mesmo disco da base: baixe uma cópia com frequência.'
  $('#backups').innerHTML=table(['Data','Tipo','Tamanho',''],data.backups.map(x=>[new Date(x.date).toLocaleString('pt-BR'),kindsOfCopy[x.kind]||x.kind,size(x.size),{html:`<button class="link" data-copy="${esc(x.name)}">Baixar</button>`}]))
 }catch(err){say(err.message||'Erro ao listar backups')}
}
async function fetchCopy(name){
 const res=await fetch('/backup',{method:'POST',headers:{'Content-Type':'application/json','X-Axis':'1'},body:JSON.stringify(name?{name}:{})})
 if(res.status===401)return login()
 if(!res.ok)throw Error((await res.json()).error||'Erro ao gerar o backup')
 const file=/filename="([^"]+)"/.exec(res.headers.get('content-disposition'))?.[1]||'axis-backup.db'
 download(await res.arrayBuffer(),file,'application/octet-stream')
 say('Backup baixado: '+file)
 if(page==='backup')loadBackups()
}
function render(){
 const admin=user.role==='admin'
 const mine=rights[user.role].filter(k=>k!=='reversal'),inGroup=Object.values(groups).flat()
 const heads={},grouped=Object.entries(groups).flatMap(([label,keys])=>{const ks=keys.filter(k=>mine.includes(k));if(ks.length)heads[ks[0]]=label;return ks})
 const rest=mine.filter(k=>!inGroup.includes(k));if(rest.length)heads[rest[0]]='Controle'
 const nav=['home',...grouped,...rest,'ledger','reports',...(admin?['users','backup']:[]),'password']
 if(!nav.includes(page))page='home'
 const pages={home:()=>firstSteps()+home(),ledger:()=>`<article class="box"><div class="fields">${select('filter','Material',[['','Todos'],...state.materials.map((m,i)=>[i,m.name])])+input('from','De','date','','',false)+input('to','Até','date','','',false)}</div><button id="export" class="blue">Exportar Excel</button><div id="rows"></div></article>`,
 backup:backupPage,
 reports:reportPage,
 }
 root.innerHTML=`<aside>${brand}<nav>${nav.map(k=>`${heads[k]?`<small>${heads[k]}</small>`:''}<button data-page="${k}" class="${page===k?'active':''}"><svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" aria-hidden="true"><path d="${paths[k]}"/></svg>${names[k]}</button>`).join('')}</nav></aside>
 <main><header><div><b>Central de britagem</b><br><small>${br(today())} · ${esc(user.login)} / ${roles[user.role]||user.role}</small></div><div class="line"><span class="tag">Operação</span><button id="logout">Sair</button></div></header><section><div class="line"><h1>${names[page]}</h1><button id="refresh">Atualizar</button></div>${(pages[page]||form)()}</section></main>`
 if($('#mixDashboard'))mountMix($('#mixDashboard'),state,user,mixFilters,esc,canReverse())
 if(page==='ledger'){$('[name=filter]').value=filter;refreshRows()}
 if(page==='reports'){$('[name=kind]').value=report.kind;refreshReport()}
 if(page==='backup')loadBackups()
 if($('#entry'))preview(true)
}
// Relatórios: escolha do tipo e período; a tela, o Excel e a impressão usam o mesmo cálculo.
function reportPage(){
 if(!report.to){report.to=today();report.from=monthStart()}
 const one=single.includes(report.kind)
 return `<form class="box no-print" id="reportForm"><div class="fields">${select('kind','Relatório',Object.entries(reports))}${one?'':input('from','De','date',report.from)}${input('to',report.kind==='daily'?'Dia':'Até','date',report.to)}</div><div class="line"><span></span><div class="line"><button type="button" id="reportExcel" class="blue">Exportar Excel</button><button type="button" id="reportPrint">Imprimir ou salvar PDF</button></div></div></form><div id="report"></div>`
}
const shown=v=>v===null||v===undefined||v===''?'—':typeof v==='number'?fmt(v):esc(v)
function refreshReport(kindChanged=false){
 const f=$('#reportForm')
 report.kind=f.elements.kind.value
 if(kindChanged)return render()
 if(f.elements.from)report.from=f.elements.from.value||report.from
 report.to=f.elements.to.value||today()
 let r
 try{r=build(state,report.kind,report.from,report.to)}catch(err){$('#report').innerHTML=`<p class="alert warn">${esc(err.message)}</p>`;return null}
 $('#report').innerHTML=`<div class="print-only"><b>AXIS · Estoque</b> · Operação · emitido em ${br(today())} por ${esc(user.login)}</div><div class="report-head"><h2>${esc(r.title)}</h2><small>${esc(r.period)} · Operação</small></div>`+r.sections.map(x=>{
  const num=x.cols.map((_,k)=>x.rows.some(row=>typeof row[k]==='number')?' class="n"':'')
  return `<article class="report"><h2>${esc(x.name)}</h2><div class="scroll"><table><thead><tr>${x.cols.map((c,k)=>`<th${num[k]}>${esc(c)}</th>`).join('')}</tr></thead><tbody>${x.rows.map(row=>`<tr>${row.map((v,k)=>`<td${num[k]}>${shown(v)}</td>`).join('')}</tr>`).join('')}</tbody>${x.total?`<tfoot><tr>${x.total.map((v,k)=>`<td${num[k]}>${v===null||v===''?'':shown(v)}</td>`).join('')}</tr></tfoot>`:''}</table>${x.rows.length?'':'<p class="muted">Sem registros neste período.</p>'}</div>${x.note?`<p class="muted note">${esc(x.note)}</p>`:''}</article>`}).join('')
 return r
}
function refreshRows(){
 filter=$('[name=filter]').value
 const rows=ledger(filter,$('[name=from]').value,$('[name=to]').value)
 $('#rows').innerHTML=table(cols,rows.map(show))
 return rows
}
function stops(f){
 const from=f.querySelectorAll('[name=stopFrom]'),to=f.querySelectorAll('[name=stopTo]'),why=f.querySelectorAll('[name=stopReason]')
 return [...from].map((x,n)=>({from:x.value,to:to[n].value,reason:why[n].value}))
}
const span=p=>{const m=t=>+t.slice(0,2)*60+ +t.slice(3);return p.from&&p.to?((m(p.to)-m(p.from)+1440)%1440||1440):0}
function preview(init=false){
 const f=$('#entry'),d=Object.fromEntries(new FormData(f)),p=$('#preview')
 const m=state.materials[d.i]
 if(init&&['survey','config'].includes(page)){
  f.elements.density.value=m.density??''
  if(page==='config'){
   f.elements.minimum.value=m.minimum??0;f.elements.goal.value=m.goal??0;f.elements.rate.value=m.rate??0
   f.elements.rate.disabled=!m.made
  }
 }
 if(page==='register'){
  const kindsFor=d.list==='equipment'?equipmentKinds.map(k=>[k,k]):d.list==='materials'?Object.entries(materialKinds):[]
  const sel=f.elements.kind,box=$('#kindBox')
  if(sel.dataset.list!==d.list){sel.innerHTML=kindsFor.map(([v,t])=>`<option value="${esc(v)}">${esc(t)}</option>`).join('');sel.dataset.list=d.list}
  box.style.display=kindsFor.length?'':'none';sel.disabled=!kindsFor.length
 }
 let text=''
 if(page==='survey'){
  const q=summary(state,+d.i).balance,physical=d.volume*f.elements.density.value
  text='Saldo teórico '+fmt(q)+' t. '+(d.volume&&f.elements.density.value?'Medido '+fmt(physical)+' t · ajuste '+fmt(physical-q)+' t. ':'')+'Fechamento no fim do dia, somando todos os montes.'
 }
 if(page==='shift'){
  const stop=stops(f).reduce((n,x)=>n+span(x),0),h=d.end-d.start-stop/60
  const counted={}
  for(const x of piles(f))if(x.count&&x.unit){const c=counted[x.i]||={t:0,b:0};c.t+=x.count*x.unit;if(x.end!==''&&x.start!=='')c.b+=x.end-x.start}
  text=fmt(stop)+' min de paradas · '+fmt(h)+' h produtivas · '+state.materials.map((x,i)=>[x,i]).filter(([x])=>x.made).map(([x,i])=>{
   const c=counted[i]
   if(c)return x.name+' '+fmt(c.t)+' t por conchadas'+(c.b>0?' ('+fmt(c.t/c.b)+' t/h na correia)':'')
   return x.name+' '+(x.rate?fmt(x.rate*h)+' t':'sem taxa')
  }).join(' • ')
 }
 if(page==='scale'&&d.gross&&d.tare&&init!=='qty')f.elements.qty.value=round(d.gross-d.tare)
 if(page==='mix'&&state.recipes[d.recipe]&&+d.qty>0)text='Consumo previsto · '+Object.entries(changes(state.recipes[d.recipe],d.qty)).map(([i,n])=>state.materials[i].name+' '+fmt(Math.abs(n))+' t').join(' • ')+(state.recipes[d.recipe].scale?' · Agregados baixam pelo ticket da balança':'')
 if(page==='demand'&&d.item?.[0]==='r'&&+d.qty>0)text='Necessidade total · '+Object.entries(doses(state.recipes[d.item.slice(1)],+d.qty)).map(([i,n])=>state.materials[i].name+' '+fmt(n)+' t').join(' • ')
 if(page==='demand')f.elements.front.disabled=d.item?.[0]!=='m'
 if(page==='load')text='Use +1 a cada descarga da pá e −1 para corrigir a contagem.'
 if(page==='config')text=m.made?'Taxas valem para os próximos lançamentos. Taxa zero exclui a fração da estimativa.':'Material de terceiros: a meta avança com as compras lançadas em Insumos.'
 if(page==='config'&&demandStatus(state).materials.some(x=>x.i===+d.i))text+=' Este material está na Demanda da obra, então o painel mostra a necessidade calculada no lugar da meta digitada.'
 p.textContent=text;p.hidden=!text
}
// Sugere a t por concha calibrada pela balança quando o campo está vazio.
function fillUnit(row){const u=row.querySelector('[name=pileUnit]'),c=calib(row.querySelector('[name=pileI]').value);if(!u.value&&c){u.value=c;u.title='Média das cargas pesadas na balança'}}
root.oninput=e=>{if(e.target.name==='pileI')fillUnit(e.target.closest('.pile'))
 if($('#entry')&&e.target.closest('#entry'))preview(e.target.name==='i'||(e.target.name==='qty'?'qty':false))}
root.onchange=async e=>{
 if(page==='ledger'&&e.target.name)refreshRows()
 if(page==='reports'&&e.target.closest('#reportForm'))refreshReport(e.target.name==='kind')
}
root.onsubmit=async e=>{
 e.preventDefault()
 const f=e.target,d=Object.fromEntries(new FormData(f))
 if(f.id==='reportForm')return
 const button=f.querySelector('button.primary')
 button.disabled=true
 try{
  if(f.id==='clearOperation'){
   if(!confirm('Zerar todos os dados da operação e encerrar todas as sessões?'))return
   const res=await fetch('/clear-operation',{method:'POST',headers:{'Content-Type':'application/json','X-Axis':'1'},body:JSON.stringify({...d,rev:state.rev})})
   const result=await res.json()
   if(res.status===401)login()
   if(!res.ok)throw Error(result.error||'Não foi possível zerar a base')
   login()
   alert('Base zerada. Backup salvo no servidor em '+result.safety+'. Entre novamente.')
   return
  }
  if(f.id==='login'){if(await api('login',d)&&await api('state'))render();return}
  if(page==='survey'&&!confirm('O saldo será ajustado ao peso medido e o material ficará fechado até o fim da data informada. Confirmar?'))return
  if(page==='register')d.active=!!d.active
  if(page==='recipe')d.weighed=!!d.weighed
  if(page==='demand'){d[d.item[0]==='r'?'recipe':'i']=d.item.slice(1);d.also=new FormData(f).getAll('also');delete d.item}
  if(page==='recipe')d.kg=state.materials.map((_,i)=>+d['kg'+i])
  if(page==='config')d.rate??=0
  if(page==='shift'){d.stops=stops(f);d.piles=piles(f);for(const k of ['stopFrom','stopTo','stopReason','pileI','pileCount','pileUnit','pileStart','pileEnd'])delete d[k]}
  let ok
  if(page==='users')ok=await api('user',{...d,plants:new FormData(f).getAll('plants'),active:!!d.active})
  else if(page==='password'){
   if(d.password!==d.confirm)throw Error('As senhas novas não conferem')
   ok=await api('password',{old:d.old,password:d.password})
  }else ok=await api('event',{entry:{...d,date:d.date||today(),type:page}})
  if(ok){render();say(page==='password'?'Senha alterada':'Registro salvo · Operação')}
 }catch(err){say(err.message)}finally{button.disabled=false}
}
function download(bytes,name,type){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([bytes],{type}))
 a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
root.onclick=async e=>{
 const el=e.target.closest('button')
 if(!el)return
 const {id,dataset:t}=el
 try{
  if(t.page||t.filter!==undefined){filter=t.filter??'';page=t.page||'ledger';pending=null;render();window.scrollTo(0,0)}
  if(t.reverse){
   const reason=prompt('Motivo do estorno (fica registrado no extrato):')
   if(reason?.trim()&&await api('event',{entry:{type:'reversal',target:+t.reverse,note:reason.trim()}})){render();say('Lançamento estornado. Lance o valor correto, se houver.')}
  }
  if(t.edit){
   const x=users.find(u=>u.login===t.edit),f=$('#entry')
   f.elements.login.value=x.login;f.elements.role.value=x.role;f.elements.active.checked=!!x.active
   f.querySelectorAll('[name=plants]').forEach(c=>c.checked=x.plants.includes(c.value))
   f.elements.login.focus()
  }
  if(t.demand){
   const d=state.demands.find(x=>x.name===t.demand),f=$('#entry'),at=n=>state.recipes.findIndex(r=>r.name===n)
   f.elements.name.value=d.name;f.elements.item.value=d.recipe?'r'+at(d.recipe):'m'+d.i
   f.elements.qty.value=d.qty;f.elements.from.value=d.from;f.elements.front.value=d.front||''
   f.querySelectorAll('[name=also]').forEach(c=>c.checked=!!d.also?.some(n=>at(n)===+c.value))
   preview();f.elements.name.focus()
  }
  if(t.demandToggle&&await api('event',{entry:{type:'demand',date:today(),name:t.demandToggle,active:!!t.on}})){render();say(t.demandToggle+(t.on?' reativado':' desativado'))}
  if(t.toggle){
   const [list,name,kind,off]=JSON.parse(t.toggle)
   if(await api('event',{entry:{type:'register',date:today(),list,name,kind:kind||undefined,active:off}})){render();say(name+(off?' reativado':' desativado'))}
  }
  if(id==='addStop'){$('#stops').insertAdjacentHTML('beforeend',stopRow());preview()}
  if(t.removeStop!==undefined){el.closest('.stop').remove();preview()}
  if(id==='addPile'){$('#piles').insertAdjacentHTML('beforeend',pileRow());fillUnit($('#piles').lastElementChild);preview()}
  if(t.removePile!==undefined){el.closest('.pile').remove();preview()}
  if(id==='refresh'&&await api('state'))render()
  if(id==='logout'){await api('logout');login()}
  if(id==='plus'||id==='minus')$('#count').value=Math.max(0,+$('#count').value+(id==='plus'?1:-1))
  if(id==='export'){
   const rows=refreshRows().map(r=>[br(r.date),r.material,r.origin,r.doc,r.ref,r.user,r.q,r.balance])
   download(writeXlsx([cols,...rows],'Extrato'),'extrato-operacao-'+today()+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  }
  if(id==='backupNow'||t.copy){el.disabled=true;try{await fetchCopy(t.copy)}finally{el.disabled=false}}
  if(id==='restore'){
   const file=$('#restoreFile').files[0]
   if(!file)return say('Selecione o arquivo de backup')
   if(prompt('Isto substitui TODA a base em uso pelo backup '+file.name+'. Digite RESTAURAR para confirmar.')?.trim().toUpperCase()!=='RESTAURAR')return say('Restauração cancelada')
   el.disabled=true
   try{
    const res=await fetch('/restore',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Axis':'1'},body:file})
    const data=await res.json()
    if(res.status===401)return login()
    if(!res.ok)throw Error(data.error||'Erro ao restaurar')
    login();say('Base restaurada. Entre novamente. A base anterior ficou guardada como '+data.safety)
   }finally{el.disabled=false}
  }
  if(id==='reportExcel'){
   const r=refreshReport()
   if(r)download(writeXlsx(sheet(r),r.title),r.title.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,'-')+'-operacao-'+report.to+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  }
  if(id==='reportPrint'){refreshReport();print()}
  if(id==='scalePreview'){
   const file=$('#scaleFile').files[0]
   if(!file)return say('Selecione o arquivo da balança')
   const rows=/\.csv$/i.test(file.name)?readCsv(await file.text()):await readXlsx(await file.arrayBuffer())
   pending=scaleRows(rows,state,$('#scaleUnit').value)
   render()
  }
  if(id==='scaleCancel'){pending=null;render()}
  if(id==='scaleConfirm'){
   const entries=pending.rows.filter(r=>!r.errors.length).map(({entry:x})=>({line:x.line,date:x.date,doc:x.doc,i:x.i,plate:x.plate,note:x.note,qty:x.qty,gross:x.gross,tare:x.tare}))
   if(confirm('Importar '+entries.length+' ticket(s) da balança em Operação?')&&await api('batch',{entries})){pending=null;render();say(entries.length+' ticket(s) importados')}
  }
 }catch(err){say(err.message)}
}
api('state').then(ok=>{if(ok)render()}).catch(err=>{login();say(err.message)})
