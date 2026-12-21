import test from 'node:test'
import assert from 'node:assert/strict'
import {apply,empty} from '../public/core.mjs'
import {build} from '../public/relatorios.mjs'
function scenario(){
 const s=empty(),add=(type,b)=>apply(s,{date:'2025-05-02',type,...b},'eng')
 add('register',{list:'fronts',name:'Frente A'})
 add('register',{list:'equipment',name:'Pá 01',kind:'Pá carregadeira'})
 add('register',{list:'suppliers',name:'Distribuidora X'})
 add('survey',{date:'2025-05-01',i:2,volume:200,density:1.5,note:'Abertura'})
 add('scale',{doc:'B1',i:2,qty:30,note:'Frente A',plate:'AAA1A11'})
 add('scale',{doc:'B2',i:2,qty:20,note:'frente a',plate:'AAA1A11'})
 add('scale',{doc:'B3',i:2,qty:10,note:'Vizinho',plate:'BBB2B22'})
 add('scale',{doc:'B4',i:2,qty:99,note:'Frente A',plate:'BBB2B22'})
 add('reversal',{target:8,note:'Erro'})
 add('load',{doc:'B1',i:2,count:6,note:'Pá 01'})
 add('load',{doc:'B2',i:2,count:5,note:'Pá 01'})
 add('load',{doc:'B9',i:2,count:4,note:'Pá 01'})
 add('recipe',{name:'BGS v1',unit:'t',plant:'solos',kg:{2:500}})
 add('mix',{doc:'U1',recipe:0,qty:40,note:'Frente A'})
 add('buy',{doc:'NF1',i:8,qty:20,note:'Distribuidora X',price:3500})
 add('buy',{doc:'NF2',i:8,qty:10,note:'Distribuidora X',price:3800})
 add('buy',{doc:'NF3',i:8,qty:5,note:'Distribuidora X'})
 return s
}
test('Relatórios dos cadastros: frente, placa, pá, fornecedor e cobertura',()=>{
 const s=scenario()
 const f=build(s,'fronts','2025-05-01','2025-05-31').sections
 assert.deepEqual(f[0].rows,[['Frente A',2,50],['Vizinho (sem cadastro)',1,10]])
 assert.deepEqual(f[0].total,['Total',3,60])
 assert.deepEqual(f[2].rows,[['Frente A','BGS v1','t',1,40]])
 const p=build(s,'plates','2025-05-01','2025-05-31').sections[0].rows
 assert.deepEqual(p.map(r=>r.slice(0,4)),[['AAA1A11',2,50,25],['BBB2B22',1,10,10]])
 const l=build(s,'loads','2025-05-01','2025-05-31').sections[0]
 assert.deepEqual(l.rows,[['Pá 01','Brita 1',2,11,50,4.545455,4,5]])
 assert.match(l.note,/1 carga/)
 const c=build(s,'purchases','2025-05-01','2025-05-31').sections
 assert.deepEqual(c[0].rows,[['Distribuidora X','CAP 50/70',3,35,108000,3600]])
 assert.deepEqual(c[1].rows,[['CAP 50/70',30,108000,3600]])
 const k=build(s,'cover','','2025-05-02').sections[0].rows
 // Brita 1: 300 − 60 (balança) − 20 (usina) = 220; consumo 80 em 14 dias
 assert.deepEqual(k.find(r=>r[0]==='Brita 1'),['Brita 1',220,80,5.71,38,'09/06/2025'])
 assert.deepEqual(k.find(r=>r[0]==='CAP 50/70').slice(4),[null,'Sem consumo'])
})

test('Cobertura preserva dias inteiros e descarta frações só no final',()=>{
 for(const [volume,expected] of [[20,14],[19.999,13],[10,0],[20.1,14]]){
  const s=empty()
  apply(s,{type:'survey',date:'2025-04-29',i:2,volume,density:1,note:'Abertura'},'eng')
  apply(s,{type:'scale',date:'2025-04-30',i:2,qty:10,doc:'T1',note:'Obra'},'eng')
  const row=build(s,'cover','','2025-04-30').sections[0].rows[0]
  assert.equal(row[4],expected)
  if(volume===20)assert.equal(row[5],'14/05/2025')
 }
})

test('Conchadas seguem a competência da balança, inclusive após estorno',()=>{
 const s=empty(),apr='2025-04-30',may='2025-05-01'
 const report=date=>build(s,'loads',date,date).sections[0]
 apply(s,{type:'load',date:apr,i:2,doc:'X1',count:4,note:'Pá'},'eng')
 assert.match(report(apr).note,/1 carga/)
 const ticket=apply(s,{type:'scale',date:may,i:2,doc:'X1',qty:28,note:'Obra'},'eng')
 assert.deepEqual(report(apr).rows,[])
 assert.doesNotMatch(report(apr).note,/1 carga/)
 assert.deepEqual(report(may).rows[0].slice(2,6),[1,4,28,7])
 apply(s,{type:'reversal',date:may,target:ticket.id,note:'Correção'},'eng')
 assert.deepEqual(report(may).rows,[])
 assert.match(report(apr).note,/1 carga/)
})
