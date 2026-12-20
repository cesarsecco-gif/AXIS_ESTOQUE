import test from 'node:test'
import assert from 'node:assert/strict'
import {apply,empty,summary} from '../public/core.mjs'
const add=(s,type,b)=>apply(s,{date:'2025-01-02',type,...b},'teste')
test('Balanço, conchas sem baixa dupla e fechamento',()=>{
 const s=empty()
 add(s,'survey',{date:'2025-01-01',i:2,density:2,volume:250,note:'Abertura'})
 add(s,'config',{i:2,density:1.5,goal:800,rate:20})
 add(s,'shift',{doc:'T1',start:20,end:28,stop:60,note:'Teste'})
 add(s,'load',{doc:'a1',count:6,i:2,note:'Pá'})
 add(s,'scale',{doc:'A1',qty:30,i:2,note:'Trecho'})
 add(s,'recipe',{name:'Traço 1',unit:'t',plant:'solos',kg:{2:250,1:750}})
 add(s,'mix',{doc:'U1',recipe:0,qty:100,note:'Obra'})
 assert.equal(summary(s,2).balance,585)
 assert.equal(summary(s,1).balance,-75)
 assert.equal(summary(s,2).produced,140)
 assert.throws(()=>add(s,'recipe',{name:'traco  1',unit:'t',kg:{2:250}}))
 assert.throws(()=>add(s,'scale',{doc:' a1 ',qty:30,i:2,note:'Trecho'}))
 assert.throws(()=>add(s,'scale',{doc:'u1',qty:30,i:2,note:'Trecho'}))
 const survey={i:2,volume:380,density:1.5,note:'Teste'}
 assert.equal(add(s,'survey',survey).delta[2],-15)
 assert.equal(summary(s,2).balance,570)
 assert.throws(()=>add(s,'survey',survey))
 assert.throws(()=>add(s,'scale',{doc:'A3',qty:30,i:2,note:'Trecho'}))
})
test('Medição zero, valor ausente e parada inválida',()=>{
 const s=empty()
 const b={i:0,volume:'',density:1.5,note:'Teste'}
 assert.throws(()=>add(s,'survey',b))
 assert.throws(()=>add(s,'shift',{doc:'T1',start:20,end:21,stop:90,note:'Teste'}))
 add(s,'survey',{...b,volume:0})
 assert.ok(summary(s,0).last)
 assert.equal(summary(s,1).last,null)
})
