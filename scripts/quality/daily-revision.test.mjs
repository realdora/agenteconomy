import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {checkDailyResult, checkDailyRows, dailyVersion, prepareDaily} from '../dune/daily-revision.mjs'
import {foldX402DailySeries} from '../dune/baseline-lib.mjs'
import {displayTokenShare, x402ContractIssues} from '../dune/x402-contract.mjs'

const read = file => JSON.parse(readFileSync(new URL('../../'+file,import.meta.url)))
const {days:original} = read('ops/audit/verification-20261212/daily-scenario.json')
// Expected increments are independent of the migration input.
const days = original.map((r,i)=>{
  const pieverse=[21,4,0,0,0,0,0][i], Dexter=i===6?3:0
  return {...r,pieverse,Dexter,scenario:r.scenario+pieverse+Dexter}
})
const coverage = {registryVersion:'2026-10-22-coinbase-base-v2'}
const previous = {coverage}
const end = '2026-12-12'
function frozen(cutoff) {
  return {coverage,cutoff,source:'test',daily:days.filter(d=>d.day<cutoff).map(d=>({day:d.day,txs:d.published}))}
}
const rows = days.flatMap(d => ['Legacy','PayAI','DayDreams','OpenFacilitator','pieverse','Dexter'].map(project => ({
  period:d.day, project, daily_version:dailyVersion,
  txs:project==='Legacy'?d.published:d[project], added_txs:d[project]??0
})).filter(r=>r.txs))

test('all eight cutoff positions give the same seven daily totals after folding',()=>{
  for (const cutoff of [...days.map(d=>d.day),end]) {
    const input=frozen(cutoff)
    const base=prepareDaily(input,previous,true)
    assert.deepEqual(input,frozen(cutoff))
    const window=rows.filter(r=>r.period>=cutoff)
    if(window.length) checkDailyRows(window,base,end)
    const folded=window.length?foldX402DailySeries(base,window,end):base
    assert.deepEqual(folded.daily,days.map(d=>({day:d.day,txs:d.scenario})))
    assert.equal(folded.daily.reduce((a,b)=>a+b.txs,0),2165770)
    assert.equal(prepareDaily(folded,folded,true),folded)
    assert.throws(()=>prepareDaily(folded,previous,true))
    assert.throws(()=>prepareDaily(folded,folded,false))
  }
})

test('fail closed for missing evidence, mixed queries, bad dates, totals or attribution',()=>{
  const input=frozen('2026-12-08')
  assert.equal(prepareDaily(input,previous,false),input)
  assert.throws(()=>prepareDaily(frozen('2026-12-13'),previous,true))
  const base=prepareDaily(input,previous,true)
  input.daily[0].txs++
  assert.throws(()=>prepareDaily(input,previous,true))
  input.daily.shift()
  assert.throws(()=>prepareDaily(input,previous,true))
  assert.throws(()=>checkDailyRows(rows,input,end))
  assert.throws(()=>checkDailyRows([...rows,rows.at(-1)],base,end))
  assert.throws(()=>checkDailyRows(rows.filter(r=>r.period!=='2026-12-08'),base,end))
  for (const patch of [{daily_version:undefined},{added_txs:0},{period:end},{txs:2},{txs:null},{project:'Other'}]) {
    assert.throws(()=>checkDailyRows([...rows.slice(0,-1),{...rows.at(-1),...patch}],base,end))
  }
})

test('new split inputs reconcile, legacy rounded endpoints remain approximate',()=>{
  const data=read('public/data.json')
  assert.equal(displayTokenShare({usdcSharePct:100}),'≈100%')
  const s=data.x402.tokenSplit={usdcSharePct:100,usdcVol:42,totalVol:42,usdcTxs:3,totalPayments:4}
  assert.equal(displayTokenShare(s),'100%')
  const bad=()=>x402ContractIssues(data).some(i=>i.id==='contract.x402TokenSplit')
  assert.equal(bad(),false)
  s.totalVol++
  assert.equal(bad(),true)
  delete s.totalVol
  assert.equal(bad(),true)
})

test('partial, capped or incomplete daily responses cannot advance the baseline',()=>{
  const ok={state:'QUERY_STATE_COMPLETED',result:{rows,metadata:{total_row_count:rows.length}}}
  const validate=(patch,limit=5000)=>checkDailyResult({...ok,...patch},limit,true,'run',end)
  validate({})
  for (const patch of [{is_partial:true},{state:'QUERY_STATE_COMPLETED_PARTIAL'},{next_uri:'/more'},
      {_executionStatus:{state:'QUERY_STATE_FAILED'}},{result:{rows}},{result:{rows,metadata:{total_row_count:1000}}}])
    assert.throws(()=>validate(patch))
  assert.throws(()=>validate({},rows.length))
  const base=prepareDaily(frozen(end),previous,true)
  base.daily[0].txs++
  assert.throws(()=>prepareDaily(base,base,true),/frozen total/)
})

test('keep RPC and diagnostic evidence separate, even at the same total',()=>{
  const base=prepareDaily(frozen(days[0].day),previous,true)
  const {provenance}=base.dailyCoverage
  assert.deepEqual(provenance.rpcProjects,['pieverse','Dexter'])
  assert.deepEqual(provenance.diagnosticProjects,['PayAI','DayDreams','OpenFacilitator'])
  const invalid=structuredClone(base)
  invalid.dailyCoverage.provenance.rpcEvidenceSha256='stale'
  assert.throws(()=>prepareDaily(invalid,invalid,true),/mismatch/)
  assert.throws(()=>checkDailyRows(rows.map(r=>({...r,daily_version:'2026-12-12-daily-v3'})),base,end))
  const shifted=rows.map(r=>r.project==='pieverse'?{...r,project:'Dexter'}:r)
  assert.throws(()=>checkDailyRows(shifted,base,end),/verified window/)
  const mixed=rows.map(r=>r.period!==days[0].day ? r :
    r.project==='Legacy'?{...r,txs:r.txs-4}:r.project==='pieverse'?{...r,txs:r.txs+4}:r)
  checkDailyRows(mixed,base,end)
})

test('Celo is counted once from the first UTC day after the diagnostic',()=>{
  const base=prepareDaily(frozen(end),previous,true)
  const celo={period:end,project:'Celo',daily_version:dailyVersion,txs:7,added_txs:7}
  assert.equal(base.dailyCoverage.celoFrom,end)
  assert.equal(base.dailyCoverage.provenance.celo.from,end)
  const through='2026-12-13'
  checkDailyRows([celo],base,through)
  const folded=foldX402DailySeries(base,[celo],through)
  assert.deepEqual(folded.daily.at(-1),{day:end,txs:7})
  assert.equal(prepareDaily(folded,folded,true),folded)
  assert.throws(()=>checkDailyRows([celo,celo],base,through))
  assert.throws(()=>checkDailyRows([{...celo,added_txs:6}],base,through))
  assert.throws(()=>checkDailyRows([{...celo,period:'2026-12-11'},celo],base,through))
  assert.throws(()=>checkDailyRows([{...celo,daily_version:'2026-12-12-daily-v3.1'}],base,through))
  assert.throws(()=>checkDailyRows([{project:'Celo',txs:7,period:end}],frozen(end),through))
  const invalid=structuredClone(folded)
  invalid.dailyCoverage.celoFrom='2026-12-05'
  assert.throws(()=>prepareDaily(invalid,invalid,true))
})
