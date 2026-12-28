import test from 'node:test'
import assert from 'node:assert/strict'
import {decodeLog,collectTempo,getLogsRange} from './index-tempo.mjs'
import {tempoDays,tempoSummary} from './quality/tempo.mjs'
import {contract,reserve,firstBlock,emitters} from './quality/tempo-contracts.mjs'
import sample from '../ops/audit/verification-20261228/tempo-sample.json' with {type:'json'}

const timestamp=Date.parse('2026-12-28T00:00:00Z')/1000
const hex=n=>'0x'+n.toString(16)
const head=firstBlock+50n
const scan=(rows,prev,stop=head)=>collectTempo({
  getChainId:()=>4217,getBlockNumber:()=>stop,getBlock:()=>({number:stop,timestamp,hash:'0x'+'a'.repeat(64)}),
  request:({params:[range]})=>{
    if(stop!==head) return range.fromBlock===hex(firstBlock)?rows:[]
    assert.deepEqual(range,{address:emitters,fromBlock:hex(firstBlock),toBlock:hex(head)})
    return rows
  }
},prev,()=>timestamp*1000)
const real=sample.map(decodeLog)
const legacy=sample.find(r=>r.address===contract)
const newLog=sample.find(r=>r.address===reserve)
const stream={...legacy,blockNumber:hex(firstBlock),blockTimestamp:hex(1773723237)}
const tip={...newLog,blockNumber:hex(head-1n),blockTimestamp:hex(timestamp-1),
  topics:[...newLog.topics.slice(0,2),...legacy.topics.slice(2)]}
const today={...tip,blockNumber:hex(head),blockTimestamp:hex(timestamp),transactionHash:'0x'+'b'.repeat(64)}
const prior={totalEvents:1,coverage:{chain:4217,contract,firstBlock:String(firstBlock),headBlock:String(head-2n),logs:1}}

test('real logs use emitter-specific ABI, including uint96 and new ChannelOpened fields',()=>{
  assert.deepEqual(real.filter(r=>r.address===reserve).map(r=>r.eventName).sort(),
    ['ChannelClosed','ChannelOpened','Settled','TopUp'])
  assert.deepEqual(real.filter(r=>r.address===contract).map(r=>r.eventName).sort(),['ChannelClosed','ChannelOpened'])
  for(const r of [{...tip,address:contract},{...tip,data:tip.data+'00'},{...tip,removed:true},
      {...tip,topics:['0x'+'0'.repeat(64),...tip.topics.slice(1)]},{...tip,blockTimestamp:null}])
    assert.throws(()=>decodeLog(r))
})
test('metadata excluded, payer union, exact UTC cutoff, distinct event logs per transaction',async()=>{
  const meta={...tip,topics:['0xb0709decb0c3d6771cc43d68feeb5ac4845d0a2d607d9f118ac62b33a47a01c2',
    ...tip.topics.slice(1,3)],data:'0x'+'0'.repeat(64),logIndex:'0xff'}
  const feed=await scan([stream,tip,meta,{...tip,logIndex:'0xfe'},today],prior)
  assert.equal(feed.totalEvents,4)
  assert.equal(feed.coverage.excludedCommitments,1)
  assert.deepEqual(feed.coverage.emitters,{[contract]:1,[reserve]:3})
  assert.equal(feed.coverage.activeChannels7d,1)
  assert.equal(feed.uniquePayers,1)
  assert.equal(feed.uniquePayees,1)
  const days=tempoDays(feed,feed,'2026-12-29',[])
  assert.equal(days.at(-1).day,'2026-12-27')
  assert.equal(days.at(-1).events,2)
  assert.equal(days.at(-2).events,0)
})
test('lost history on either contract cannot hide behind new events',async()=>{
  const feed=await scan([stream,tip,today],prior)
  await assert.rejects(scan([stream,tip],feed),/history changed/)
  await assert.rejects(scan([stream,tip],{...prior,totalEvents:2}),/history changed/)
  await assert.rejects(scan([stream,tip,tip]),/Inconsistent/)
  await assert.rejects(scan([stream,tip,{...tip,transactionHash:today.transactionHash}]),/Invalid Tempo log/)
  await assert.rejects(scan([stream,{...tip,blockTimestamp:hex(timestamp+1)}]))
  await assert.rejects(scan([stream,{...tip,blockNumber:'0x1'}]))
  await assert.rejects(scan([stream]),/Incomplete/)
  await assert.rejects(scan([stream,tip],prior,56003964n),/checkpoint mismatch/)
})
test('RPC limits split inclusive ranges exactly, any failed half aborts',async()=>{
  const client={request:({params:[r]})=>{
    if(r.fromBlock==='0x1' && r.toBlock==='0x5') throw Error('too many results')
    return [[r.fromBlock,r.toBlock]]
  }}
  assert.deepEqual(await getLogsRange(client,1n,5n),[['0x1','0x3'],['0x4','0x5']])
  await assert.rejects(getLogsRange({request:()=>{throw Error('offline')}},1n,5n),/offline/)
})

test('rolling channel activity counts the same channel once across days, excluding head day',async()=>{
  const yesterday={...tip,transactionHash:'0x'+'c'.repeat(64),blockNumber:hex(head-2n),blockTimestamp:hex(timestamp-86401)}
  const extra={...today,topics:[today.topics[0],'0x'+'1'.repeat(64),...today.topics.slice(2)]}
  const feed=await scan([stream,yesterday,tip,extra])
  assert.equal(feed.coverage.activeChannels7d,1)
  const summary=tempoSummary(feed,prior)
  assert.deepEqual(tempoSummary(feed,summary),summary)
  assert.throws(()=>tempoSummary({...feed,uniquePayees:9},summary),/address total/)
  assert.throws(()=>tempoSummary(feed,{...summary,totalEvents:20}),/regressed/)
  assert.throws(()=>tempoSummary({...feed,coverage:{...feed.coverage,activeChannels7d:3}}),/Invalid Tempo/)
  assert.throws(()=>tempoSummary({...feed,byType:{Settled:4}}),/Invalid Tempo/)
  assert.throws(()=>tempoSummary({...feed,coverage:prior.coverage},summary),/Invalid Tempo/)
})
