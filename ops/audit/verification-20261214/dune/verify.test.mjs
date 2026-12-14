import {execFileSync} from 'node:child_process'
import {checkSourceChains} from '../../../../scripts/coverage/lib.mjs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {archive,checkReceipt,evm,payai,registry,verify} from './verify.mjs'

const rows=name=>archive(name).result.rows

test('sealed runs preserve separate counts, explicit exceptions and total cost',()=>{
  const result=verify()
  const {days,...sol}=result.payai
  assert.equal(days.length,7)
  assert.deepEqual(sol,{signatures:3119,transferRows:3131,microUSDC:'143404407',
    external:2997,externalMicroUSDC:'140925407',missingBatches:5,nativeReviewed:6})
  assert.deepEqual(result.evm,{polygonRows:18670050,questflow:0,ultravioleta:17,zero:14,usd:0.02999384})
  assert.deepEqual(result.credits,{usageDelta:13.211,compute:9.072660432})
})

test('incomplete, paginated, or mismatched executions fail closed',()=>{
  const read=f=>readFileSync(new URL(f,import.meta.url))
  const r=JSON.parse(read('receipts.json')).runs.polygon
  const x=JSON.parse(gunzipSync(read('polygon.json.gz')))
  for(const key of [{is_partial:true},{next_offset:0},{next_uri:'continued'},
    {execution_id:'different'},{state:'QUERY_STATE_FAILED'},{is_execution_finished:false}]){
    assert.throws(()=>checkReceipt(r,{...x,...key}))
  }
  x.result.rows.pop()
  assert.throws(()=>checkReceipt(r,x))
})

test('a duplicate signature or an additional missing transfer cannot become an accepted exception',()=>{
  const run=archive('payai'), raw=rows('batch')
  const [first,second]=run.result.rows
  run.result.rows[0]=second
  assert.throws(()=>payai(run,raw),/Duplicate signature/)
  run.result.rows[0]=first
  first.usdc_units='999999999'
  assert.throws(()=>payai(run,raw))
})

test('native amounts, signer and raw USDC balances are independently checked',()=>{
  const run=archive('payai')
  const bad=rows('batch')
  bad[0].payer_match=false
  assert.throws(()=>payai(run,bad))
  bad[0].payer_match=true
  bad[0].post_usdc[0]='2=0'
  assert.throws(()=>payai(run,bad),/balance mismatch/)
  run.result.rows.find(r=>r.native_rows).lamports='1950720'
  assert.throws(()=>payai(run,rows('batch')))
})

test('registration event keys and daily chain counts both matter',()=>{
  const erc=rows('erc')
  const row=erc.find(r=>r.blockchain==='elysium')
  row.invalid_keys=1
  assert.throws(()=>registry(erc))
  row.invalid_keys=0
  row.blockchain='wrong chain'
  assert.throws(()=>registry(erc))
})

test('an absent network day cannot stand in for zero hits, nor one hash for two',()=>{
  const polygon=rows('polygon'), peers=rows('peers'), ultra=rows('ultra')
  assert.throws(()=>evm(polygon.slice(1),peers,ultra))
  assert.throws(()=>evm(polygon,peers.slice(1),ultra))
  ultra[0].txid=ultra[1].txid
  assert.throws(()=>evm(polygon,peers,ultra),/Duplicate key/)
})

test('new collector rejects each archived Elysium loss without synthesizing URI rows',()=>{
  const src=JSON.parse(execFileSync('git',['show','74679a1:public/coverage-extensions.json'],
    {cwd:new URL('.',import.meta.url),maxBuffer:16000000})).erc8004Sources.recentRows
  const evidence=rows('erc')
  for(const [day,gap] of [['2026-11-28',208],['2026-11-29',213],['2026-11-30',199]]){
    const recentByChain=evidence.filter(r=>r.day===day)
      .map(r=>({day,chain:r.blockchain,registered:r.distinct_events}))
    const daily=[{day,agents:recentByChain.reduce((n,r)=>n+r.registered,0)}]
    assert.equal(recentByChain.find(r=>r.chain==='elysium').registered,gap)
    const control={daily,recentByChain,asOf:'2026-12-01T04:00:00Z'}
    assert.throws(()=>checkSourceChains([],src,control,{start:day,end:day}),/elysium/)
  }
})
