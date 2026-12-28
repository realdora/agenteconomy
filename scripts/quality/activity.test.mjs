import test from 'node:test'
import assert from 'node:assert/strict'
import {mergeAcp,acpWindow,completeResults} from '../coverage/acp.mjs'
import {reserve} from './tempo-contracts.mjs'
import {tempoDays,tempoScan,contract} from './tempo.mjs'

const run={ok:true,executionId:'test',window:{start:'2027-01-01',end:'2027-01-07'}}
const row={day:run.window.end,chain:'base',created:2,funded:1,submitted:0,completed:1,rejected:0}
const read=stored=>acpWindow({asOf:run.window.end,...stored},run)
test('ACP requires a complete response, including empty results',()=>{
  const p={execution_id:'test',state:'QUERY_STATE_COMPLETED',result:{rows:[],metadata:{total_row_count:0}}}
  assert.deepEqual(completeResults(p,'test'),[])
  for(const partial of [{execution_id:'other'},{next_offset:1},{state:'QUERY_STATE_PARTIAL'},{result:{}},
    {result:{rows:[],metadata:{total_row_count:1}}}]) assert.throws(()=>completeResults({...p,...partial},'test'))
})
test('ACP sums chains, replaces zeros on rescan and leaves unknown days missing',()=>{
  const first=mergeAcp(null,[],run.window,'test')
  assert.equal(read(first).completed,0)
  const next=mergeAcp(first,[row,{...row,chain:'arc'}],run.window,'test')
  assert.equal(read(next).completed,2)
  assert.equal(read(next).daily.length,7)
  assert.equal(read({...next,emptyDays:next.emptyDays.filter(r=>r.day!==run.window.start)}),null)
  assert.equal(acpWindow({...next,asOf:row.day},{...run,ok:false}),null)
  for(const bad of [{},{day:'2027-01-08'},{chain:'other'},{completed:null},{completed:-1}]){
    assert.throws(()=>mergeAcp(next,[row,{...row,...bad}],run.window,'test'))
  }
})
const stamp=Date.parse('2027-03-10T01:00:00Z')/1000
const scan=()=>tempoScan(9764000n,9764010n,4217,stamp,stamp,['Settled'])
const log={blockNumber:9764001n,logIndex:1,address:contract,eventName:'Settled',args:{payer:'a',payee:'b'}}
const other={...log,address:reserve,logIndex:2,blockNumber:9764006n}
test('Tempo requires a fresh head, continuous history and valid logs',()=>{
  assert.throws(()=>tempoScan(1n,2n,4217,stamp,stamp+901,[]))
  assert.throws(()=>tempoScan(1n,2n,1,stamp,stamp,[]))
  for(const logs of [[log,log],[{...log,removed:true}],[{...log,blockNumber:0n}],null]){
    assert.throws(()=>scan().accept(9764000n,9764005n,logs))
  }
  const s=scan()
  s.accept(9764000n,9764005n,[log])
  assert.throws(()=>s.finish(1))
  assert.throws(()=>s.accept(9764007n,9764010n,[]))
  s.accept(9764006n,9764010n,[other])
  assert.throws(()=>s.finish(stamp))
  assert.equal(s.finish(1).through,'2027-03-09')
})
test('Tempo rejects one-sided scans and withholds legacy or inconsistent snapshots',()=>{
  const partial=scan()
  partial.accept(9764000n,9764010n,[log])
  assert.throws(()=>partial.finish(1))
  const s=scan()
  s.accept(9764000n,9764010n,[log,other])
  const data={daily:['2027-03-09','2027-03-10'].map((day,i)=>({day,events:1,reserveEvents:i,byType:{Settled:1}})),
    totalEvents:2,byType:{Settled:2},coverage:s.finish(1)}
  const feed={...data,updatedAt:'2027-03-11T00:01:00Z'}
  const issues=[]
  const recent=f=>tempoDays(data,f,'2027-03-11',issues)
  assert.equal(recent(feed).at(-1).day,'2027-03-09')
  assert.equal(recent(feed).at(-2).events,0)
  assert.equal(recent(feed)[0].day,'2026-03-18')
  assert.deepEqual(recent({...feed,coverage:undefined}),[])
  assert.deepEqual(recent({...feed,daily:[]}),[])
  assert.deepEqual(recent({...feed,coverage:{...feed.coverage,through:'2027-03-10'}}),[])
  assert.equal(issues.length,3)
})
