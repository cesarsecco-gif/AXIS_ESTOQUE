import test from 'node:test'
import assert from 'node:assert/strict'
import {apply,empty} from '../public/core.mjs'
import {build,sheet,movement,days} from '../public/relatorios.mjs'
import {writeXlsx,readXlsx} from '../public/planilha.mjs'
// Cenário sintético: Brita 1 (código 2) com abertura, dois turnos, balança, usina, estorno e nova medição.
function scenario(){
 const s=empty(),add=(type,b,user='eng')=>apply(s,{type,...b},user)
 add('survey',{date:'2025-03-01',i:2,volume:100,density:1.5,note:'Abertura'})
 add('config',{date:'2025-03-01',i:2,density:1.5,goal:1000,rate:20})
 add('shift',{date:'2025-03-02',doc:'T1',start:100,end:110,stops:[{from:'08:00',to:'09:00',reason:'Chuva'},{from:'13:00',to:'13:30',reason:'Manutenção'}],note:'Britador 1'},'campo')
 add('shift',{date:'2025-03-03',doc:'T2',start:110,end:118,note:'Britador 1'},'campo')
 add('scale',{date:'2025-03-02',doc:'B1',i:2,qty:30,note:'Frente A'},'bal')
 add('scale',{date:'2025-03-03',doc:'B2',i:2,qty:12,note:'Frente A'},'bal')
 add('recipe',{date:'2025-03-01',name:'BGS v1',unit:'t',plant:'solos',kg:{2:500}})
 add('mix',{date:'2025-03-03',doc:'U1',recipe:0,qty:40,note:'Frente B'},'usina')
 add('reversal',{target:6,note:'Peso errado'})
 add('survey',{date:'2025-03-04',i:2,volume:240,density:1.5,note:'Topografia'})
 return s
}
test('Resumo de movimentação: saldo inicial, origens, estorno e saldo final',()=>{
 const s=scenario()
 const m=movement(s,'2025-03-02','2025-03-04')
 const row=m.rows.find(r=>r[0]==='Brita 1')
 // [nome, inicial, produção, compras, balança, usinas, ajustes, final]
 assert.deepEqual(row,['Brita 1',150,330,0,-30,-20,-70,360])
 assert.equal(m.rows.length,1)
 const day=build(s,'daily','','2025-03-02')
 assert.deepEqual(day.sections[0].total,['Total','',null,null,10,90,8.5,170])
 assert.deepEqual(day.sections[1].rows,[['Chuva',60],['Manutenção',30]])
 assert.deepEqual(day.sections[2].rows,[['Brita 1',1,30]])
 assert.deepEqual(build(s,'movement','2025-03-01','2025-03-31').sections[1].rows,[['Usina de solos','BGS v1','t',40,1]])
})
test('Fechamento entre inventários, paradas, metas e estornos',()=>{
 const s=scenario()
 const c=build(s,'closing','2025-03-01','2025-03-31').sections[0].rows
 assert.equal(c.length,1)
 // calculado 430, medido 360, diferença −70 sobre 330 t produzidas em 16,5 h
 assert.deepEqual(c[0].slice(3),[430,360,-70,-21.2,330,16.5,20,15.76])
 const p=build(s,'stops','2025-03-01','2025-03-31').sections
 assert.deepEqual(p[0].rows[0],[2,18,1.5,16.5,91.7])
 assert.deepEqual(p[1].rows.map(r=>r[0]),['Chuva','Manutenção'])
 const g=build(s,'goals','','2025-03-04').sections[0].rows[0]
 assert.deepEqual(g.slice(0,6),['Brita 1',1000,330,33,670,23.57])
 assert.deepEqual(g.slice(6),[29,'02/04/2025'])
 assert.equal(days('2025-03-04',29),'2025-04-02')
 const a=build(s,'audit','2025-03-01','2025-03-31').sections
 assert.equal(a[0].rows.length,1)
 assert.deepEqual([a[0].rows[0][2],a[0].rows[0][3],a[0].rows[0][5],a[0].rows[0][6],a[0].rows[0][8]],['Balança','B2',12,'Peso errado','bal'])
 assert.ok(a[1].rows.some(r=>r[0]==='campo'&&r.at(-1)===2))
 assert.throws(()=>build(s,'stops','2025-03-05','2025-03-01'),/depois da final/)
})
test('Relatório exportado em Excel e lido de volta',async()=>{
 const rows=sheet(build(scenario(),'daily','','2025-03-02'))
 const back=await readXlsx(writeXlsx(rows,'Boletim diário'))
 assert.equal(back[0][0],'Boletim diário · 02/03/2025')
 assert.ok(back.some(r=>r[0]==='Total'&&r.includes(170)))
})
