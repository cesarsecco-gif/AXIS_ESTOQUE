import test from 'node:test'
import assert from 'node:assert/strict'
import {apply,empty,summary} from '../public/core.mjs'
import {build} from '../public/relatorios.mjs'
const add=(s,type,b)=>apply(s,{date:'2025-04-01',type,...b},'eng')

test('Conchadas da bica substituem a taxa só do material contado e dão t/h da correia',()=>{
 const s=empty()
 add(s,'config',{i:4,density:1.6,goal:1000,rate:20})
 add(s,'config',{i:3,density:1.5,goal:1000,rate:10})
 // Pedrisco (4): 40 conchadas × 3 t = 120 t, correia 8 h → 15 t/h. Brita 0 (3) segue pela taxa.
 const e=add(s,'shift',{doc:'T1',start:100,end:110,note:'Britador',piles:[{i:4,count:40,unit:3,start:50,end:58}]})
 assert.equal(e.delta[4],120)
 assert.equal(e.delta[3],100)
 assert.deepEqual(e.piles,[{i:4,count:40,unit:3,tons:120,start:50,end:58,belt:8}])
 // Sem horímetro da correia vale só a produção contada.
 add(s,'shift',{doc:'T2',start:110,end:115,note:'Britador',piles:[{i:4,count:10,unit:3,start:'',end:''}]})
 assert.equal(summary(s,4).balance,150)
 const belt=build(s,'costs','2025-04-01','2025-04-01').sections.at(-1)
 assert.deepEqual(belt.rows,[['Pedrisco',2,50,3,150,8,15]])
 // Estorno devolve a produção contada.
 add(s,'reversal',{target:e.id,note:'Erro'})
 assert.equal(summary(s,4).balance,30)
})

test('Conchadas da bica validam material, contagem e correia',()=>{
 const s=empty()
 add(s,'config',{i:4,density:1.6,goal:1000,rate:20})
 const shift=p=>add(s,'shift',{doc:'T'+Math.random(),start:0,end:5,note:'B',piles:[p]})
 assert.throws(()=>shift({i:8,count:5,unit:3}),/agregado produzido/)
 assert.throws(()=>shift({i:4,count:2.5,unit:3}),/inteiro/)
 assert.throws(()=>shift({i:4,count:5,unit:0}))
 assert.throws(()=>shift({i:4,count:5,unit:3,start:10,end:9}),/correia/)
 // Sem taxa cadastrada, o turno vale se houver conchadas.
 const t=empty()
 const e=apply(t,{date:'2025-04-01',type:'shift',doc:'X',start:0,end:4,note:'B',piles:[{i:0,count:3,unit:5}]},'eng')
 assert.deepEqual(e.delta,{0:15})
})
