import test from 'node:test'
import assert from 'node:assert/strict'
import {apply,empty,summary} from '../public/core.mjs'
import {build} from '../public/relatorios.mjs'
test('Meta de material de terceiros avança com compras e estornos, sem contar saídas',()=>{
 const s=empty(),add=(type,b)=>apply(s,{type,date:'2025-03-02',...b},'eng')
 add('config',{i:7,density:1.4,goal:100,rate:0})
 add('config',{i:2,density:1.5,goal:1000,rate:10})
 const buy=add('buy',{doc:'NF1',i:7,qty:40,note:'Fornecedor'})
 add('buy',{doc:'NF2',i:7,qty:30,note:'Fornecedor'})
 add('scale',{doc:'B1',i:7,qty:5,note:'Frente A'})
 add('shift',{doc:'T1',start:0,end:10,note:'Britador'})
 assert.equal(summary(s,7).received,70)
 add('reversal',{target:buy.id,note:'Nota errada'})
 assert.equal(s.materials[7].goal,100)
 assert.deepEqual([summary(s,7).received,summary(s,7).produced,summary(s,7).balance],[30,0,25])
 assert.deepEqual([summary(s,2).produced,summary(s,2).received],[100,0])
 const [made,bought]=build(s,'goals','','2025-03-02').sections
 assert.deepEqual(made.rows.map(r=>r[0]),['Brita 1'])
 assert.deepEqual(bought.rows[0].slice(0,5),['Cimento',100,30,30,70])
})
