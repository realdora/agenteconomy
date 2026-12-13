// Fixed Dec 5–11 UTC window. No requests and no writes to the published feed.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {dailyMembership} from '../../../scripts/dune/owned/registry-lib.mjs'
import './followup.mjs'

const read=f=>readFileSync(new URL(f,import.meta.url),'utf8')
const load=f=>JSON.parse(read(f+'.json'))
const sha=s=>createHash('sha256').update(s).digest('hex')
const owned='../../../scripts/dune/owned/'
const c=load('candidates'), snapshot=load('registry-observations'), follow=load('facilitator-followup')
const {sources,reference,base,dexter,solana}=snapshot
const legacy=read(owned+'generated/x402Daily.sql')
const next=read(owned+'generated/x402DailyV3.sql')
const cumulative=read(owned+'generated/x402Cumulative.sql')
const rpc=load(owned+'repairs/2026-12-12-base')
const diagnostic=load(owned+'repairs/2026-12-12')
assert.equal(sha(legacy),c.sql.daily)
assert.equal(sha(cumulative),c.sql.cumulative)
assert.equal(snapshot.observed,c.observed)
assert.equal(reference.length,159)
const key=r=>r.chain+':'+r.address
const clean=a=>a.startsWith('0x')?a.toLowerCase():a
const index=rows=>new Map(rows.map(r=>[key(r),r]))
const daily=index(dailyMembership(legacy)), revised=index(dailyMembership(next))
assert.equal(daily.size,123)
assert.equal(revised.size,dailyMembership(next).length)
// Celo starts after this fixed Dec 5–11 audit. Check its exact scope before
// reconstructing the historical membership, without changing the evidence.
const celo={chain:'celo',address:'0x0d74d5cefd2e7f24e623330ebe3d8d4cb45ffb48',project:'Celo',added:true}
assert.deepEqual(revised.get(key(celo)),celo)
assert.ok(next.includes("xf.project <> 'Celo' OR et.block_time >= TIMESTAMP '2026-12-12'"))
revised.delete(key(celo))
assert.equal(revised.size,128)
for(const [k,v] of daily)assert.deepEqual(revised.get(k),v)
// The cumulative query repeats its registry in CASE and IN and reverses the column order for extensions.
const registry=[...cumulative.matchAll(/\('([^']+)',\s*'?(0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})'?\s*,\s*'(\w+)'\)/g)]
  .map(([,project,a,chain])=>({project,address:clean(a),chain}))
const transfer=index([...registry,...dailyMembership(cumulative)])
assert.equal(transfer.size,131)
const covered=r=>r.chain==='solana'?transfer.has(key(r)):[...transfer.values()].some(t=>
  t.address===r.address && (t.project.toLowerCase()!=='coinbase'||r.chain==='base'))
const ref=reference.map(([project,chain,address,deprecated])=>{
  assert.ok(c.gitBlobs[project+'.ts'])
  const r={project,chain,address,deprecated}
  return {...r,daily:daily.get(key(r))?.project??null,staged:revised.get(key(r))?.project??null,
    sameChainRegistry:transfer.has(key(r)),cumulativeScope:covered(r)}
})
const active=ref.filter(r=>!r.deprecated)
assert.equal(index(active).size,c.counts.count)
assert.equal(active.length,c.counts.count)
assert.equal(active.filter(r=>r.daily).length,c.counts.daily)
assert.equal(active.filter(r=>!r.daily&&!r.sameChainRegistry).length,c.counts.neither)
assert.deepEqual(active.filter(r=>!r.daily).map(key).sort(),c.candidates.map(key).sort())
const signers=(p,family)=>sources.find(r=>r.project===p)?.signers?.[family]?.map(clean)??[]
assert.equal(sources.length,34)
assert.equal(new Set(sources.map(r=>r.project)).size,34)
assert.deepEqual(new Set(signers('polygon','eip155:137')),new Set(load('polygon').signers))
assert.equal(signers('payai','eip155:*').length,15)
const pay=load('paycohort')
assert.deepEqual(base.blocks,c.baseBoundaries.map(b=>b[0]))
assert.deepEqual(base.blocks,[pay.rows[0].block,pay.rows.at(-1).block])
const baseCount=new Map(c.candidates.filter(r=>r.chain==='base').map(r=>[r.address,r.delta]))
function record(a,counts){
  assert.ok([2,8].includes(counts.length))
  assert.ok(counts.every((n,i)=>Number.isSafeInteger(n)&&n>=0&&(!i||n>=counts[i-1])))
  const delta=counts.at(-1)-counts[0]
  if(baseCount.has(a))assert.equal(delta,baseCount.get(a))
  baseCount.set(a,delta)
}
pay.addresses.forEach((a,i)=>record(a,pay.rows.map(r=>r.nonces[i])))
for(const row of base.rows)record(row.address,row.counts)
record(follow.receipts.from,follow.base.rows.slice(-8).map(r=>r.count))
const observed=[]
for(const {project} of sources){
  for(const a of new Set([...signers(project,'eip155:8453'),...signers(project,'eip155:*')])){
    const r={project,chain:'base',address:a}
    assert.ok(baseCount.has(a))
    observed.push({...r,nonceDelta:baseCount.get(a),daily:daily.get(key(r))?.project??null,
      staged:revised.get(key(r))?.project??null,cumulativeScope:covered(r)})
  }
}
const extraPay=observed.filter(r=>r.project==='payai'&&!pay.addresses.includes(r.address))
assert.equal(extraPay.length,10)
assert.ok(extraPay.every(r=>r.nonceDelta===0))
const day=time=>new Date(time*1000).toISOString().slice(0,10)
const seen=new Set()
for(const [project,proof] of [['pieverse',follow.receipts],['Dexter',dexter]]){
  const sender=rpc.senders[project]
  assert.equal(sha(JSON.stringify(proof)),sender.receiptSha256)
  assert.equal(proof.chain,8453)
  assert.equal(proof.from,sender.address)
  assert.ok(signers(project.toLowerCase(),'eip155:*').includes(proof.from))
  assert.equal(baseCount.get(proof.from),proof.txs.length)
  assert.ok(!daily.has(key(sender)))
  assert.equal(revised.get(key(sender)).project,project)
  assert.equal(covered(sender),project==='pieverse')
  for(const [i,t] of proof.txs.entries()){
    assert.equal(t.nonce,proof.txs[0].nonce+i)
    assert.ok(!seen.has(t.hash)&&t.success&&rpc.days.includes(day(t.timestamp)))
    seen.add(t.hash)
  }
  assert.deepEqual(rpc.days.map(d=>proof.txs.filter(t=>day(t.timestamp)===d).length),sender.counts)
}
assert.equal(seen.size,28)
const dc=c.candidates.find(r=>r.address===dexter.from)
assert.equal(dexter.txs[0].nonce,dc.startNonce)
assert.equal(dexter.txs.at(-1).nonce+1,dc.endNonce)
assert.deepEqual(dexter.txs.filter(t=>t.legs.length).map(t=>t.legs[0].units),['1000006'])
assert.equal(dexter.txs.filter(t=>BigInt(t.wei)>0n).length,2)
assert.ok(signers('payai','solana:*').includes(solana.address))
const solKey='solana:'+solana.address
assert.ok(!daily.has(solKey)&&!revised.has(solKey)&&!transfer.has(solKey))
assert.ok(solana.complete && solana.genesis.startsWith('5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp'))
assert.ok(solana.pages[0].start>=1797033600 && solana.pages.at(-1).end<1796428800)
assert.deepEqual(solana.days.map(r=>r.day),rpc.days)
assert.equal(solana.days.reduce((n,r)=>n+r.ok,0),3131)
assert.equal(new Set(solana.samples.map(r=>r.signature)).size,14)
for(const d of rpc.days)assert.equal(solana.samples.filter(r=>r.day===d).length,2)
for(const r of solana.samples){
  assert.ok(r.signer&&r.feePayer&&day(r.time)===r.day)
  assert.deepEqual(r.transfers,['EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'])
}
const days=diagnostic.days.map((row,i)=>{
  const pieverse=rpc.senders.pieverse.counts[i], Dexter=rpc.senders.Dexter.counts[i]
  return {...row,pieverse,Dexter,delta:row.delta+pieverse+Dexter,scenario:row.scenario+pieverse+Dexter}
})
const report={reference:active.length,daily:active.filter(r=>r.daily).length,staged:active.filter(r=>r.staged).length,
  retainedDeprecated:ref.filter(r=>r.deprecated&&r.daily).length,baseObserved:observed.length,
  signersAvailable:sources.filter(s=>Object.keys(s.signers??{}).length).length,
  scenario:days.reduce((n,r)=>n+r.scenario,0),delta:days.reduce((n,r)=>n+r.delta,0)}
assert.equal(report.scenario,2165770)
console.log(report)
export {report,ref,observed,days}
