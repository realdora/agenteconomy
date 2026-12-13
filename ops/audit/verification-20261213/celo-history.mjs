// Offline only. Pass the restored R2 production directory and a full Git checkout.
// stdout is a reproducible report. Never write to the archive, feeds or baselines.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'

const [, ,root,repo='.']=process.argv
const git=(rev,path)=>execFileSync('git',['show',rev+':'+path],{cwd:repo})
const baseline=rev=>JSON.parse(git(rev,'scripts/dune/baselines.json'))
const signer='0x0d74d5cefd2e7f24e623330ebe3d8d4cb45ffb48'
const cutoff='2026-11-13'
const num=(b,name,key='txs')=>b.x402.protocols.find(r=>r.name===name)?.[key]??0
const hash=b=>createHash('sha256').update(b).digest('hex')
const plus=day=>new Date(Date.parse(day)+86400000).toISOString().slice(0,10)
const seen={x402Chains:new Set(),x402Cumulative:new Set()}
const days={x402Chains:new Map(),x402Cumulative:new Map()}
const manifests=readdirSync(join(root,'days')).filter(f=>/^2026-\d\d-\d\d\.json$/.test(f)&&f<='2026-12-13.json').sort()
let signerRows=0,blobs=0,latest
for(const f of manifests){
  const m=JSON.parse(readFileSync(join(root,'days',f)))
  assert(m.complete && m.date+'.json'===f)
  function load(path) {
    const entry=m.files.find(r=>r.file===path)
    assert(entry&&/^[a-f0-9]{64}$/.test(entry.sha256))
    const b=readFileSync(join(root,'objects',entry.sha256+'.blob'))
    assert.equal(hash(b),entry.sha256)
    assert.equal(b.length,entry.bytes)
    blobs++
    return JSON.parse(b)
  }
  for(const [key,id] of [['x402Chains',8734676],['x402Cumulative',8748138]]){
    const q=load('dune/'+key+'/result.json')
    assert.equal(q.query_id,id)
    assert.equal(q.state,'QUERY_STATE_COMPLETED')
    assert(!q.is_partial&&!q.next_uri&&!q.next_offset)
    const rows=q.result.rows
    assert.equal(rows.length,q.result.metadata.total_row_count)
    if(key==='x402Cumulative' && m.date==='2026-12-13') latest=q
    if(seen[key].has(q.execution_id))continue
    seen[key].add(q.execution_id)
    const byDay=new Map()
    for(const r of rows){
      const day=r.day.slice(0,10)
      if(day>=cutoff||day>=q.execution_ended_at.slice(0,10))continue
      if(['tx_from','tx_hash','address','signer'].some(k=>k in r)) signerRows++
      const group=r.blockchain??r.facilitator
      if(!byDay.has(day))byDay.set(day,{})
      const g=byDay.get(day)
      assert(!Object.hasOwn(g,group)&&Number.isSafeInteger(r.total_txn))
      g[group]=r.total_txn
    }
    for(const [d,counts] of byDay){
      const prev=days[key].get(d)
      if(!prev||prev.at<q.execution_ended_at)days[key].set(d,{at:q.execution_ended_at,counts})
    }
  }
}
function window(from,end){
  let chain=0,other=0,common=0,named=0
  const gaps=[]
  for(let d=from;d<end;d=plus(d)){
    const c=days.x402Chains.get(d)?.counts,p=days.x402Cumulative.get(d)?.counts
    if(!c||!p){gaps.push(d);continue}
    common++
    chain+=c.celo??0
    other+=p.Other??0
    named+=p.Celo??0
  }
  return {from,untilExclusive:end,common,gaps,chain,other,named}
}
// Contributor assertions are inputs to compare, never a source of baseline edits.
const claims=[232745,528875,2642,149149,81606],cents=[2258999,1032990,53548,2335792,82868]
const ids=['3d5e2f7','17efe2e','d50e78a','2acb038','c3d5ed7','97bc268']
const checkpoints=ids.map(rev=>{
  const b=baseline(rev)
  return {rev,cutoff:b.x402.cutoff,other:num(b,'Other'),otherUSD:num(b,'Other','vol'),named:num(b,'Celo'),
    chain:b.x402Chains?.cutoff===b.x402.cutoff?b.x402Chains.counts.celo:null}
})
const months=claims.map((claim,i)=>{
  const a=checkpoints[i],b=checkpoints[i+1]
  assert.equal(a.cutoff,'2026-'+String(7+i).padStart(2,'0')+'-01')
  return {from:a.cutoff,untilExclusive:b.cutoff,claim,claimCents:cents[i],
    otherDelta:b.other-a.other,otherUsdDelta:b.otherUSD-a.otherUSD,
    chainDelta:a.chain==null?null:b.chain-a.chain,archive:window(a.cutoff,b.cutoff)}
})
const end=baseline('97bc268'),start=baseline('8315a17'),next=baseline('6f923dc')
assert.equal(end.x402.cutoff,cutoff)
assert.equal(end.x402Chains.cutoff,cutoff)
assert.equal(num(end,'Celo'),0)
assert.equal(next.x402.cutoff,plus(cutoff))
assert.equal(num(next,'Celo'),6742)
const before=git('97bc268','scripts/dune/owned/templates/x402Cumulative.sql').toString().toLowerCase()
assert(!before.includes(signer)&&before.includes("else 'other'"))
assert(git('97bc268','scripts/dune/owned/registries/6057445.sql').toString().toLowerCase().includes(signer))
assert(git('2bbaa86','scripts/dune/owned/templates/x402Cumulative.sql').toString().toLowerCase().includes(signer+" then 'celo'"))
const claim=claims.reduce((a,b)=>a+b),chain=end.x402Chains.counts.celo
const current=baseline('bed5804'),feed=JSON.parse(git('bed5804','public/data.json'))
assert.equal(latest.execution_id,feed.meta.queries.x402Cumulative.executionId)
const totals=Object.fromEntries(current.x402.protocols.map(p=>[p.name,p.txs]))
for(const r of latest.result.rows)if(r.day.slice(0,10)>=current.x402.cutoff)
  totals[r.facilitator]=(totals[r.facilitator]??0)+r.total_txn
assert.equal(Object.values(totals).reduce((a,b)=>a+b,0),feed.x402.totalTxs)
const report={cutoff,signer,archive:{manifests:manifests.length,blobs,uniqueChain:seen.x402Chains.size,
  uniqueCumulative:seen.x402Cumulative.size,signerRows},checkpoints,months,
  comparison:{claim,claimCents:cents.reduce((a,b)=>a+b),chain,unattributedRemainder:chain-claim,
    chainStart:start.x402Chains.cutoff,chainBeforeStart:start.x402Chains.counts.celo,
    firstNamedDay:cutoff,firstNamedCount:num(next,'Celo'),protocolsApprox:end.x402.protocolsApprox},
  snapshot:{commit:'bed5804',execution:latest.execution_id,total:feed.x402.totalTxs,
    celo:totals.Celo,pieverse:totals.Pieverse,ifReassigned:totals.Celo+claim,gap:totals.Pieverse-totals.Celo-claim},
  decision:'Hold. No signer-level membership or priced transfer evidence for the entire frozen period. Chain and facilitator aggregates cannot establish the intersection.'}
console.log(JSON.stringify(report,null,2))
