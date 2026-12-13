// Fixed snapshots only. No live queries. Neither scenario is an authorized migration input.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inspectPayaiSolana} from '../../monitor/coverage.mjs'
import {days as staged} from './registry-review.mjs'
import {evidence,replay} from './payai-solana.mjs'

const load=name=>JSON.parse(readFileSync(new URL(name+'.json',import.meta.url)))
const {observations,archived,production,main,legacy,oldSamples,overlap}=load('payai-coverage')
const manifest=load('../../../scripts/dune/owned/manifest')
const {report,rows}=replay(evidence())
assert.equal(main,report.address)
assert.equal(legacy,load('pay-sol').account)
assert.notEqual(main,legacy)
assert.equal(overlap,0)
assert.equal(new Set(oldSamples.map(r=>r.signature)).size,14)
for(const r of oldSamples){
  assert.ok(r.signer&&r.payer)
  assert.equal(new Date(r.time*1000).toISOString().slice(0,10),r.date)
}
assert.equal(oldSamples.filter(r=>r.transfers.length===1&&r.transfers[0]==='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v').length,13)
const keys=['x402Daily','x402Cumulative','x402Chains']
for(const list of [observations,production]){
  assert.equal(list.length,59)
  assert.ok(list.every((r,i)=>!i||r.day>list[i-1].day))
}
for(const day of production){
  for(const key of keys){
    assert.deepEqual(archived[day[key]],{key,legacy:true,main:false})
  }
}
// The 59 archived days predate promotion of the revised daily query.
assert.equal(manifest.dailyAlternative.generated,'generated/x402Daily.sql')
for(const key of keys){
  const atCapture=key==='x402Daily'?manifest.dailyAlternative:manifest.queries[key]
  assert.equal(production.at(-1)[key],atCapture.sqlSha256)
}
assert.equal(observations.filter(r=>r.status==='observed').length,39)
let previous
for(const r of observations){
  assert.equal(r.checkedAt.slice(0,10),r.day)
  const ok=r.status==='observed'
  if(ok){
    assert.match(r.sha256,/^[a-f0-9]{64}$/)
    assert.ok(r.kinds.some(([k,a])=>k==='solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1'&&a===legacy))
  }else assert.equal(r.status,'error')
  const response=ok?{kinds:r.kinds.map(([network,feePayer])=>({network,extra:{feePayer}}))}:{error:'unavailable'}
  const {issues,payers}=inspectPayaiSolana({x402:{coverage:{registryVersion:manifest.version}}},response,previous)
  assert.deepEqual(payers,ok?[main]:null)
  assert.deepEqual(issues.map(x=>x.id),ok?['registry.payaiSolana']:['registry.payaiReference','registry.payaiSolana'])
  if(payers)previous=payers
}

// Test a specific decoding ambiguity. Hold all other fields fixed.
// Both projections include self and zero transfers and assume one row per System transfer.
export const scenarios=report.days.map((d,i)=>{
  assert.equal(d.day,staged[i].day)
  assert.equal(oldSamples.filter(r=>r.date===d.day).length,2)
  const dayRows=rows.filter(r=>r.day===d.day)
  const model=includeBatch=>{
    const legs=dayRows.map(r=>r.legs+r.systemTransfers-(includeBatch?0:r.batch))
    return {transferRows:legs.reduce((s,n)=>s+n,0),signatures:legs.filter(n=>n>0).length}
  }
  return {day:d.day,staged:staged[i].scenario,withoutBatch:model(false),expanded:model(true)}
})
const sum=f=>scenarios.reduce((s,r)=>s+f(r),0)
assert.equal(sum(r=>r.staged),2165770)
assert.equal(sum(r=>r.withoutBatch.transferRows),3125)
assert.equal(sum(r=>r.withoutBatch.signatures),3119)
assert.equal(sum(r=>r.expanded.transferRows),3135)
assert.equal(sum(r=>r.expanded.signatures),3124)
console.log('Verified 59 PayAI observation snapshots, 177 SQL definitions, 14 legacy samples and both batch scenarios.')
