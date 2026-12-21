import test from 'node:test'
import assert from 'node:assert/strict'
import {apply,empty,stockStatus,week} from '../public/core.mjs'

test('Limites da autonomia e prioridade do estoque mínimo',()=>{
 for(const [days,tone] of [[null,'neutral'],[0,'bad'],[2.99,'bad'],[3,'warn'],[6.99,'warn'],[7,'ok']])
  assert.equal(stockStatus(10,days)[0],tone)
 assert.equal(stockStatus(10,20,10)[1],'Repor estoque')
 assert.equal(stockStatus(9,null,10)[0],'bad')
 assert.equal(stockStatus(-1,null)[0],'bad')
})

test('Mínimo por material preservado em clientes antigos e desativado com zero',()=>{
 const s=empty()
 const set=b=>apply(s,{date:'2025-03-01',type:'config',i:8,density:1,goal:0,...b},'eng')
 assert.equal(set({minimum:'12.5'}).minimum,12.5)
 set({})
 assert.equal(s.materials[8].minimum,12.5)
 assert.throws(()=>set({minimum:-1}))
 assert.equal(set({minimum:0}).minimum,0)
})

test('Sete dias incluem o início, dias vazios e usinas, excluem estornos e compras',()=>{
 const s=empty(),ref='2025-03-01'
 const add=(type,b)=>apply(s,{type,date:ref,...b},'eng')
 add('config',{i:2,density:1,rate:10,goal:100})
 add('shift',{doc:'T1',start:2,end:5,stop:0,note:'Britador'})
 add('buy',{doc:'NF',qty:10,i:8,note:'Fornecedor'})
 add('scale',{date:'2025-02-22',doc:'A',qty:20,i:2,note:'Obra'})
 add('scale',{date:'2025-02-23',doc:'B',qty:5,i:2,note:'Obra'})
 const ticket=add('scale',{doc:'C',qty:6,i:2,note:'Obra'})
 add('reversal',{target:ticket.id,note:'Erro'})
 add('recipe',{name:'BGS',plant:'solos',unit:'t',kg:{2:500}})
 add('mix',{doc:'M',recipe:0,qty:8,note:'Obra'})
 const rows=week(s,ref)
 assert.deepEqual(rows.map(r=>r.scale),[5,0,0,0,0,0,0])
 assert.deepEqual(rows.at(-1),{date:ref,shift:30,scale:0,mix:4})
})
