import test from 'node:test'
import assert from 'node:assert/strict'
import {apply,empty,activeOf,aggregate,summary} from '../public/core.mjs'
import {movement} from '../public/relatorios.mjs'
const add=(s,type,b)=>apply(s,{date:'2025-04-01',type,...b},'eng')
test('Cadastros: frentes, equipamentos, fornecedores e materiais novos',()=>{
 const s=empty()
 add(s,'register',{list:'fronts',name:'PR-317 km 12'})
 add(s,'register',{list:'equipment',name:'Britador primário',kind:'Britador'})
 add(s,'register',{list:'equipment',name:'Pá 01',kind:'Pá carregadeira'})
 add(s,'register',{list:'suppliers',name:'Distribuidora X'})
 assert.throws(()=>add(s,'register',{list:'equipment',name:'Sem tipo',kind:'Avião'}),/tipo do equipamento/)
 assert.throws(()=>add(s,'register',{list:'outro',name:'x'}),/tipo de cadastro/)
 // nome repetido (maiúsculas, espaços) atualiza em vez de duplicar
 add(s,'register',{list:'fronts',name:'pr-317  KM 12',active:false})
 assert.equal(s.lists.fronts.length,1)
 assert.equal(activeOf(s,'fronts').length,0)
 add(s,'register',{list:'fronts',name:'PR-317 km 12',active:true})
 assert.deepEqual(activeOf(s,'equipment','Britador').map(x=>x.name),['Britador primário'])
 // material novo vai para o fim e não muda os códigos
 add(s,'register',{list:'materials',name:'Brita 3',kind:'made'})
 add(s,'register',{list:'materials',name:'Emulsão RR-1C',kind:'input'})
 assert.deepEqual(s.materials.slice(10).map(m=>[m.name,m.made]),[['Brita 3',true],['Emulsão RR-1C',false]])
 assert.ok(aggregate(s.materials[10],10)&&!aggregate(s.materials[11],11)&&aggregate(s.materials[6],6))
 assert.throws(()=>add(s,'register',{list:'materials',name:'Cal',kind:'x'}),/tipo do material/)
 // lançamentos guardam o item escolhido; texto fora do cadastro continua aceito, sem vínculo
 add(s,'config',{i:10,density:1.5,goal:100,rate:10})
 const shift=add(s,'shift',{doc:'T1',start:0,end:5,note:'britador primário'})
 assert.equal(shift.equip,'Britador primário')
 assert.equal(shift.delta[10],50)
 assert.equal(add(s,'scale',{doc:'B1',i:10,qty:5,note:'PR-317 KM 12'}).front,'PR-317 km 12')
 assert.equal(add(s,'scale',{doc:'B2',i:10,qty:5,note:'Outra obra'}).front,undefined)
 assert.equal(add(s,'load',{doc:'B1',i:10,count:2,note:'Pá 01'}).equip,'Pá 01')
 const buy=add(s,'buy',{doc:'NF1',i:11,qty:20,note:'Distribuidora X',price:3500})
 assert.deepEqual([buy.supplier,buy.price,buy.value],['Distribuidora X',3500,70000])
 assert.equal(add(s,'buy',{doc:'NF2',i:11,qty:2,note:'Outro'}).price,undefined)
 assert.throws(()=>add(s,'buy',{doc:'NF3',i:10,qty:2,note:'x'}),/insumo comprado/)
 // material desativado não recebe lançamento, mas segue no saldo e nos relatórios
 add(s,'register',{list:'materials',name:'Emulsão RR-1C',active:false})
 assert.throws(()=>add(s,'buy',{doc:'NF4',i:11,qty:2,note:'x'}),/desativado/)
 assert.equal(summary(s,11).balance,22)
 assert.ok(movement(s,'2025-04-01','2025-04-01').rows.some(r=>r[0]==='Emulsão RR-1C'&&r.at(-1)===22))
 assert.equal(s.events.filter(e=>e.type==='register').length,9)
})
