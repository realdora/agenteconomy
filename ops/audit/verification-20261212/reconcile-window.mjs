// Fixed seven-day comparison only. Never modify production data or a folded baseline.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8')
const load=f=>JSON.parse(read(f+'.json'))
const run=load('diagnostic'),published=load('publication')
const rows=run.result.rows
assert.equal(run.sqlSHA256,createHash('sha256').update(read('review-window.sql')).digest('hex'))
assert.equal(run.state,'QUERY_STATE_COMPLETED')
assert.equal(rows.length,run.rowCount)
assert.equal(run.rowCount,25)
const daily=read('../../../scripts/dune/owned/generated/x402Daily.sql')
const cumulative=read('../../../scripts/dune/owned/generated/x402Cumulative.sql')
const wallets={PayAI:load('PayAI').sender,DayDreams:load('DayDreams').sender,OpenFacilitator:load('openfac').transactions[0].payer}
for(const [project,wallet] of Object.entries(wallets)){
  const contains=s=>wallet.startsWith('0x')?s.toLowerCase().includes(wallet):s.includes(wallet)
  assert(contains(read('review-window.sql')))
  assert(!contains(daily),'Stop using this comparison after membership changes')
  assert.equal(contains(cumulative),project==='PayAI')
}
const sum=(rs,key)=>rs.reduce((s,r)=>s+r[key],0)
assert.equal(published.daily.length,7)
const days=published.daily.map(({day,txs},i)=>{
  assert.equal(day,'2026-12-'+String(i+5).padStart(2,'0'))
  const rs=rows.filter(r=>r.day===day)
  const additions=Object.fromEntries(Object.keys(wallets).map(p=>[p,sum(rs.filter(r=>r.project===p),'daily_units')]))
  const delta=sum(rs,'daily_units')
  return {day,published:txs,...additions,delta,scenario:txs+delta}
})
const groups=Object.groupBy(rows,r=>r.project)
const byProject=Object.entries(groups).map(([project,rs])=>{
  const stats={project,daily:sum(rs,'daily_units'),transferTx:sum(rs,'transfer_txs'),multipleUSDC:sum(rs,'multi_usdc_txs'),grossUSD:sum(rs,'gross_usd')}
  if(project!=='OpenFacilitator'){
    stats.positiveSingle=sum(rs,'single_positive_usdc_txs')
    stats.microUSDC=rs.reduce((n,r)=>n+BigInt(r.single_positive_micro_usdc),0n).toString()
  }
  return stats
})
assert.equal(sum(days,'delta'),29868)
assert.equal(sum(groups.PayAI,'failed_evm'),0)
assert.equal(sum(groups.PayAI,'transfer_txs'),29777)
assert.equal(sum(groups.PayAI,'single_positive_usdc_txs'),29415)
assert.equal(sum(groups.PayAI,'multi_usdc_txs'),110)
const baseline=sum(days,'published'),delta=sum(days,'delta')
const result={scope:'Counterfactual daily activity only. No cumulative adjustments or purchase estimates.',baseline,delta,scenario:baseline+delta,changePct:100*delta/baseline,days,byProject}
if(process.argv[2]==='--print')console.log(JSON.stringify(result,null,2))
else assert.deepEqual(result,load('daily-scenario'))

// The Mini archives scripts/ but not this audit directory. Bind the small,
// independently replayable migration input to the original evidence here.
const repair=load('../../../scripts/dune/owned/repairs/2026-12-12')
assert.equal(repair.executionId,run.executionId)
assert.deepEqual(repair.days,days)
assert.deepEqual(repair.addresses,wallets)
