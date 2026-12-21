import test from 'node:test'
import assert from 'node:assert/strict'
import {apply,empty} from '../public/core.mjs'
import {build,sheet} from '../public/relatorios.mjs'

function setup(){
 const s=empty(),date='2025-01-02'
 const add=(type,b)=>apply(s,{type,date,...b},'eng')
 add('config',{i:2,density:1.5,goal:100,rate:10})
 const shift=(doc,cost,end=2,note='A')=>add('shift',{start:0,end,stop:60,doc,note,cost})
 return {add,shift,report:()=>build(s,'costs',date,date)}
}

test('Custo ponderado considera só a produção com custo e ignora estorno',()=>{
 const {shift,report,add}=setup()
 shift('T1','100')
 shift('T2',200,5,'B')
 shift('T3','',4)
 const e=shift('T4',800)
 add('reversal',{target:e.id,note:'Erro'})
 const r=report()
 assert.deepEqual(r.sections[0].total,['Total',3,8,180,80,10,1,50,300,6])
 assert.equal(r.sections[0].rows[0].at(-1),10)
 assert.equal(r.sections[1].rows.length,3)
 assert.ok(sheet(r).some(row=>row[1]==='T2'))
})

test('Distingue custo ausente de zero e valida reais e centavos',()=>{
 const {shift,report}=setup()
 assert.throws(()=>shift('T1',-1))
 assert.throws(()=>shift('T1',1.005))
 shift('T1')
 assert.deepEqual(report().sections[0].total.slice(-2),[null,null])
 shift('T2',0)
 assert.deepEqual(report().sections[0].total.slice(-2),[0,0])
})
