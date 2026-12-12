// Aggregate comparison only. The two queries have different units and scopes.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const load=f=>JSON.parse(readFileSync(new URL(f,import.meta.url)))
const d=load('dailycheck.json')
const idx=d.addresses.indexOf('0xb2bd29925cbbcea7628279c91945ca5b98bf371b')
assert(idx>=0)
const days=new Map()
for(const x of load('payai-days.json')){
  for(const r of x.rows){
    const date=(r.day??r.period).slice(0,10)
    assert(date<x.at.slice(0,10))
    assert.equal(r.project??r.facilitator,'PayAI')
    const entry=days.get(date)??{date}
    const value=r.txs??r.total_txn
    assert(Number.isSafeInteger(value)&&value>=0)
    if(x.key in entry)assert.equal(entry[x.key],value,'Archive revisions disagree')
    entry[x.key]=value
    days.set(date,entry)
  }
}
assert.equal(days.size,6)
const totals={daily:0,cumulative:0,difference:0,nonce:0,residual:0}
const results=Array.from(days.values()).sort((a,b)=>a.date.localeCompare(b.date)).map((r,i)=>{
  const {date,x402Daily:daily,x402Cumulative:cumulative}=r
  assert.equal(date,new Date(d.rows[i].blocks[1][1]*1000).toISOString().slice(0,10))
  const nonce=d.rows[i+1].nonces[idx]-d.rows[i].nonces[idx]
  const difference=cumulative-daily
  const row={date,daily,cumulative,difference,nonce,residual:difference-nonce}
  for(const k in totals)totals[k]+=row[k]
  return row
})
console.table([...results,{date:'total',...totals}])
assert.equal(totals.residual,-57)
const cohort=load('paycohort.json')
assert.equal(new Set(cohort.addresses).size,5)
assert.equal(cohort.rows.length,8)
for(const [i,row] of cohort.rows.entries()){
  assert.equal(row.block,d.rows[i].blocks[0][0])
  assert.equal(row.nonces.length,5)
  assert.equal(row.nonces[cohort.addresses.indexOf(d.addresses[idx])],d.rows[i].nonces[idx])
  assert(row.nonces.every((n,k)=>Number.isSafeInteger(n)&&(!i||n>=cohort.rows[i-1].nonces[k])))
}
console.table(cohort.addresses.map((address,i)=>({address,week:cohort.rows.at(-1).nonces[i]-cohort.rows[0].nonces[i]})))
const sol=load('pay-sol.json')
assert.equal(sol.account,'2wKupLR9q6wXYppw8Gr2NvWxKBUqm4PPJKkQfoxHDBg4')
assert(sol.pages[0].startTime>=1797033600 && sol.pages.at(-1).endTime<1796428800)
assert.equal(sol.rows.length,7)
assert.equal(new Set(sol.pages.map(p=>p.digest)).size,sol.pages.length)
for(const [i,p] of sol.pages.entries()){
  assert(p.startTime>=p.endTime && p.count===1000)
  if(i)assert(p.startTime<=sol.pages[i-1].endTime && sol.pages[i-1].last!==p.first)
}
for(const [i,r] of sol.rows.entries()){
  assert(r.complete && r.count>=r.success && r.success>=0)
  assert.equal(r.date,new Date(d.rows[i].blocks[1][1]*1000).toISOString().slice(0,10))
}
console.log('Finalized Solana signatures mentioning PayAI:',sol.rows.reduce((n,r)=>n+r.count,0))
