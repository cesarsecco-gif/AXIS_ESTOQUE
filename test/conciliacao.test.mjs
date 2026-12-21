import test from 'node:test'
import assert from 'node:assert/strict'
import {apply,empty} from '../public/core.mjs'
import {build,sheet} from '../public/relatorios.mjs'
const apr='2025-04-30',may='2025-05-01'
const add=(s,type,b)=>apply(s,{date:may,i:2,note:'Teste',type,...b},'eng')

test('Ticket entre meses, pendências nos dois sentidos e estorno',()=>{
 const s=empty(),report=d=>build(s,'reconcile',d,d).sections
 add(s,'load',{date:apr,doc:'A',count:4})
 add(s,'scale',{doc:'B',qty:5})
 const t=add(s,'scale',{doc:'A',qty:28})
 assert.equal(report(apr)[0].rows.length,0)
 assert.equal(report(may)[0].rows[0][1],'Sem contagem')
 assert.equal(report(may)[1].rows[0][10],7)
 add(s,'reversal',{target:t.id})
 assert.equal(report(apr)[0].rows[0][1],'Sem pesagem')
 assert.equal(report(may)[1].rows.length,0)
})

test('Faltas e sobras separadas, sem contar abertura ou alterar o saldo',()=>{
 const s=empty()
 for(const i of [2,3]){
  add(s,'survey',{date:apr,i,volume:100,density:1})
  add(s,'survey',{i,volume:i===2?90:115,density:1})
 }
 const before=structuredClone(s)
 const r=build(s,'gaps',apr,may)
 assert.equal(r.sections[0].rows.length,2)
 assert.deepEqual(r.sections[0].total.slice(-2),[10,15])
 assert.ok(sheet(r).some(row=>row[0]==='Brita 1'))
 assert.deepEqual(s,before)
})
