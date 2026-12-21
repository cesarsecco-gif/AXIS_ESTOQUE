import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,apply} from '../public/core.mjs'
import {production} from '../public/usinas.mjs'
const admin={role:'admin'}
function sample(){
 const s=empty()
 function add(type,fields){apply(s,{date:'2025-02-01',type,...fields},'teste')}
 add('recipe',{name:'A',plant:'solos',unit:'t',kg:{0:100,2:900}})
 add('recipe',{name:'B',plant:'concreto',unit:'m³',kg:{2:500,7:120}})
 add('mix',{doc:'A1',recipe:0,qty:10,note:'Teste'})
 add('mix',{doc:'A2',recipe:0,qty:20,note:'Teste',date:'2025-02-02'})
 add('mix',{doc:'B1',recipe:1,qty:2,note:'Teste',date:'2025-02-02'})
 return s
}
test('Usinas: separa unidades, preserva consumo histórico e consolida por insumo',()=>{
 const s=sample()
 s.recipes[0].kg[2]=400
 const d=production(s,admin)
 assert.deepEqual(d.units,{t:30,'m³':2})
 assert.deepEqual(d.totals,{0:3,2:28,7:0.24})
 assert.equal(d.consumption,31.24)
 assert.deepEqual(d.daily[0],['2025-02-02',{t:20,'m³':2}])
 assert.equal(d.rows[0].total,1.24)
})
test('Usinas: filtra datas inclusivas, produto, insumo e permissão',()=>{
 const s=sample()
 const range={from:'2025-02-02',to:'2025-02-02'}
 assert.equal(production(s,admin,range).count,2)
 assert.equal(production(s,admin,{...range,input:'0',product:'A'}).units.t,20)
 assert.equal(production(s,admin,{...range,input:'7',product:'A'}).count,0)
 assert.equal(production(s,{role:'usina',plants:['concreto']}).count,1)
 assert.equal(production(s,admin,{from:'2025-02-01',to:'2025-02-02'}).count,3)
})
test('Usinas: mostra estorno sem contabilizar a produção ou seus insumos',()=>{
 const s=sample()
 apply(s,{type:'reversal',target:s.events.at(-1).id,note:'Correção de teste'},'teste')
 const d=production(s,admin)
 assert.equal(d.rows.length,3)
 assert.equal(d.count,2)
 assert.equal(d.units['m³'],0)
 assert.equal(d.consumption,30)
 assert.equal(d.totals[7],undefined)
})
