import test from 'node:test'
import assert from 'node:assert/strict'
import {review} from './saved-executions.mjs'
import {RECEIPT_QUERIES} from '../monitor/dune-receipts.mjs'
const now=Date.parse('2026-12-31T16:30:00Z')
function fixture(){
  const data={meta:{queries:{}}},ledger={checkedAt:new Date(now).toISOString(),queries:{}}
  for(const [key,queryId] of Object.entries(RECEIPT_QUERIES)){
    const day=key==='olas'?'2026-12-28':'2026-12-31'
    data.meta.queries[key]={queryId,executionId:key,lastCostCredits:1}
    ledger.queries[key]={records:[{queryKey:key,queryId,day,executionId:key,costCredits:1,phase:'completed'}]}
  }
  const runs={}
  for(const key of ['acpV2','erc8004Sources'])runs[key]={ok:true,executionId:key,collectedDay:'2026-12-31',
    window:{start:'2026-12-28',end:'2026-12-30'},credits:0.1}
  return [data,{runs},ledger,now]
}
test('weekly carry-forward and two separately measured extensions',()=>{
  const r=review(...fixture())
  assert.deepEqual(r.problems,[])
  assert.equal(r.rows.length,10)
  assert.equal(r.rows.filter(v=>v.day===r.today).length,9)
})
test('missing evidence, duplicates, cost drift and incomplete windows fail closed',()=>{
  for(const change of [
    (d,e,l)=>{l.queries.x402Daily.records=[]},
    (d,e,l)=>l.queries.x402Chains.records.push({...l.queries.x402Chains.records[0],executionId:'other'}),
    d=>d.meta.queries.olas.lastCostCredits++,
    (d,e)=>e.runs.acpV2.executionId='x402Daily',
    (d,e)=>e.runs.acpV2.window.end='2026-12-31',
    (d,e,l)=>l.queries.virtualsAcp.records[0].phase='executing',
    d=>d.meta.queries.x402Chains.refreshHold=true,
  ]){
    const args=fixture();change(...args);assert.ok(review(...args).problems.length)
  }
  const args=fixture();args[3]+=121000;assert.throws(()=>review(...args),/stale/)
})
