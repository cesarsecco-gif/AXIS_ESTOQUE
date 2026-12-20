import test from 'node:test'
import assert from 'node:assert/strict'
import {apply,empty,summary,cover,stopsOf,plantOf,allowed,batch,today} from '../public/core.mjs'
import {writeXlsx,readXlsx,readCsv,scaleRows,dateOf,numOf} from '../public/planilha.mjs'
const add=(s,type,b)=>apply(s,{date:'2025-01-02',type,...b},'teste')
test('Estorno devolve o saldo, libera o ticket e respeita fechamentos',()=>{
 const s=empty()
 add(s,'config',{i:2,density:1.5,goal:0,rate:10})
 const shift=add(s,'shift',{doc:'T1',start:0,end:8,note:'Teste'})
 const scale=add(s,'scale',{doc:'A1',qty:30,i:2,note:'Trecho'})
 add(s,'reversal',{target:scale.id,note:'Peso errado'})
 assert.equal(summary(s,2).balance,80)
 assert.throws(()=>add(s,'reversal',{target:scale.id,note:'De novo'}),/já estornado/)
 add(s,'scale',{doc:'A1',qty:20,i:2,note:'Trecho'})
 assert.equal(summary(s,2).balance,60)
 add(s,'reversal',{target:shift.id,note:'Turno duplicado'})
 assert.deepEqual([summary(s,2).balance,summary(s,2).produced],[-20,0])
 const survey=add(s,'survey',{date:'2025-01-03',i:2,volume:10,density:1.5,note:'Topo'})
 assert.equal(summary(s,2).balance,15)
 assert.throws(()=>add(s,'reversal',{target:shift.id+1,note:'x'}))
 add(s,'reversal',{target:survey.id,note:'Volume digitado errado'})
 assert.equal(summary(s,2).balance,-20)
 assert.equal(summary(s,2).last,null)
})
test('Paradas por intervalo, cobertura e usinas',()=>{
 assert.deepEqual(stopsOf([{from:'23:30',to:'00:15',reason:'Chuva'}]).map(x=>x.min),[45])
 assert.throws(()=>stopsOf([{from:'25:00',to:'01:00',reason:'Chuva'}]))
 assert.throws(()=>stopsOf([{from:'10:00',to:'11:00',reason:'Folga'}]))
 const s=empty()
 add(s,'config',{i:1,density:1.5,goal:0,rate:20})
 const e=add(s,'shift',{doc:'T2',start:100,end:110,note:'Teste',stops:[{from:'08:00',to:'09:30',reason:'Manutenção'}]})
 assert.equal(e.hours,8.5);assert.equal(e.delta[1],170)
 apply(s,{date:today(),type:'scale',doc:'X',i:1,qty:28,note:'Obra'},'t')
 assert.equal(cover(s,1),round2((170-28)/(28/14)))
 assert.equal(plantOf('CBUQ Faixa C'),'asfalto');assert.equal(plantOf('BGMC 5%'),'solos');assert.equal(plantOf('Concreto FCK 20 MPa'),'concreto')
 assert.ok(allowed({role:'usina',plants:['solos']},{plant:'solos'}))
 assert.ok(!allowed({role:'usina',plants:['solos']},{plant:'asfalto'}))
 assert.ok(allowed({role:'usina',plants:[]},{plant:'asfalto'}))
})
const round2=x=>Math.round(x*1e6)/1e6
test('Excel: gravação e leitura de volta',async()=>{
 const rows=[['Data','Material','Variação (t)'],['02/01/2025','Pó de pedra & <areia>',-12.5],['03/01/2025','Brita 1',1e3]]
 const back=await readXlsx(writeXlsx(rows,'Extrato'))
 assert.deepEqual(back,rows)
})
test('Importação da balança: kg, erros e duplicados',async()=>{
 const s=empty()
 add(s,'recipe',{name:'BGMC 5%',unit:'t',kg:{1:500}})
 add(s,'scale',{doc:'900',qty:10,i:3,note:'Antigo'})
 const sheet=[['Relatório de pesagens'],[],['Data','Nº Ticket','Produto','Placa','Destino','Peso Bruto','Tara','Peso Líquido'],
  [45659,'1001','BRITA 1','ABC1D23','Trecho',45000,15000,30000],
  ['03/01/2025','1002','Po de Pedra','XYZ9A87','',40000,14000,''],
  ['03/01/2025','1001','Brita 1','ABC1D23','Trecho',45000,15000,30000],
  ['03/01/2025','1003','BGMC','ABC1D23','Trecho',45000,15000,30000],
  ['03/01/2025','1004','Rachão grosso','ABC1D23','Trecho',45000,15000,30000],
  ['03/01/2025','900','Brita 0','ABC1D23','Trecho',45000,15000,30000],
  ['','','TOTAL','','','','','']]
 const read=await readXlsx(writeXlsx(sheet))
 const r=scaleRows(read,s)
 assert.equal(r.unit,'kg')
 assert.deepEqual(r.rows.map(x=>x.errors[0]||'ok'),['ok','ok','Ticket repetido','Usinado: lance em Usinas','Material não cadastrado','Ticket repetido'])
 assert.deepEqual([r.rows[0].entry.date,r.rows[0].entry.qty,r.rows[1].entry.qty,r.rows[1].entry.i,r.rows[1].entry.note],['2025-01-02',30,26,5,'Importado da balança'])
 const ok=r.rows.filter(x=>!x.errors.length).map(x=>x.entry)
 batch(s,ok,'teste')
 assert.equal(summary(s,2).balance,-30)
 assert.throws(()=>batch(s,ok,'teste'),/Linha 4/)
 const csv=readCsv('\ufeffData;Ticket;Material;Líquido\r\n04/01/2025;"2001";Brita 2;"28,5"\r\n')
 assert.equal(scaleRows(csv,s).rows[0].entry.qty,28.5)
 assert.equal(dateOf('7/1/25'),'2025-01-07');assert.equal(dateOf('19/12/2026 08:31'),'2026-12-19');assert.equal(numOf('1.234,5'),1234.5);assert.equal(numOf('30.000'),30000)
})
