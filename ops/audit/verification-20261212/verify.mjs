// Recompute the published count and replay the recorded name partitions offline.
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {walkMcp, namesDigest} from '../../../scripts/quality/registry-walk.mjs'
const read=f=>readFileSync(new URL(f,import.meta.url))
const scan=JSON.parse(read('mcp-scan.json'))
const names=JSON.parse(gunzipSync(read('mcp-names.json.gz')))
assert.equal(namesDigest(names),scan.sha256)
assert.equal(names.length,scan.count)
assert.equal(new Set(names).size,scan.count)
assert.equal(scan.ranges[0].lo,'')
let offset=0
for(const [i,r] of scan.ranges.entries()){
  assert.equal(r.hi,scan.ranges[i+1]?.lo)
  assert.ok(r.hi?r.overlap>0:r.overlap===0)
  const slice=names.slice(offset,offset+r.count)
  assert.ok(slice.every(n=>n>r.lo && (!r.hi||n<=r.hi)))
  assert.equal(namesDigest(slice),r.sha256)
  offset+=r.count
}
assert.equal(offset,names.length)
// Exercise the production collector with real names, re-paginated locally.
// The recorded online walk had overlaps. This replay is intentionally linear.
const replay=await walkMcp(cursor=>{
  const start=Number(cursor||0), rows=names.slice(start,start+100)
  return {servers:rows.map(name=>({server:{name}})),metadata:{
    count:rows.length,nextCursor:start+100<names.length?String(start+100):null
  }}
})
assert.equal(replay.sha256,scan.sha256)
assert.equal(replay.count,scan.count)
const evidence=JSON.parse(read('receipts.json')), candidates=JSON.parse(read('candidates.json')).candidates
assert.equal(new Set(evidence.base.map(r=>r.hash)).size,18)
assert.equal(new Set(evidence.solana.map(r=>r.sig)).size,12)
for(const b of evidence.base){
  assert(candidates.some(c=>c.address===b.address && c.delta>0))
  assert.equal(b.usdcLogs.length,b.usdcTransfers)
  assert.equal(b.status,'0x1')
  assert.equal(evidence.base.filter(t=>t.address===b.address).length,2)
  assert(b.timestamp>=1796428800 && b.timestamp<1797033600)
}
for(const s of evidence.solana){
  assert(candidates.some(c=>c.address===s.address && c.signatures.some(t=>t.ok && t.signature===s.sig)))
  assert.equal(evidence.solana.filter(t=>t.address===s.address).length,2)
  assert(s.signer && s.feePayer)
}
console.log('Verified',scan.count,'names,',scan.ranges.length,'ranges,',replay.pages,'replay pages and',evidence.base.length+evidence.solana.length,'transaction samples.')

import {tokenShare,displayShare} from '../../../scripts/dune/x402-contract.mjs'
const split=JSON.parse(read('split.json'))
assert.equal(new Set(split.map(x=>x.id)).size,56)
const rounded=split.filter(r=>{
  const n=tokenShare([r]).usdcSharePct
  return n<100 && n.toFixed(2)==='100.00'
})
assert.deepEqual(rounded.map(r=>r.asOf.slice(0,10)),['2026-12-10','2026-12-11'])
for(const row of rounded) assert.equal(displayShare(tokenShare([row]).usdcSharePct),'>99.99%')
const {addresses,rows}=JSON.parse(read('dailycheck.json'))
assert.equal(rows.length,8)
assert.deepEqual(addresses,candidates.filter(x=>x.delta>0).map(x=>x.address))
for(const [i,{blocks,nonces}] of rows.entries()){
  const time=1796428800+i*86400
  assert(blocks[0][1]<time && blocks[1][1]>=time && blocks[0][0]+1===blocks[1][0])
  assert.equal(nonces.length,addresses.length)
  nonces.forEach((v,j)=>{
    assert(Number.isSafeInteger(v) && (!i||v>=rows[i-1].nonces[j]))
    const c=candidates.find(x=>x.address===addresses[j])
    if(!i) assert.equal(v,c.startNonce)
    if(i===7) assert.equal(v,c.endNonce)
  })
}
const blocks=JSON.parse(read('tracked.json'))
assert.deepEqual(blocks.map(b=>b.block),evidence.base.map(x=>x.block).sort((a,b)=>a-b))
const txs=blocks.flatMap(b=>b.txs)
assert.equal(txs.length,21)
assert.equal(new Set(txs.map(x=>x.hash)).size,21)
assert(txs.every(x=>x.success && x.logs.length===1 && x.logs[0].usdc>0))
const overlap=txs.filter(t=>evidence.base.some(x=>x.hash===t.hash))
assert.equal(overlap.length,2)
assert(overlap.every(t=>t.label==='payai' && !t.daily))
assert(txs.filter(t=>t.daily==='Coinbase').length===19)
console.log('Verified 56 split executions, 7 UTC intervals, 21 tracked transactions including two overlapping PayAI samples.')
await import('./payai-check.mjs')
await import('./window.mjs')
await import('./flows.mjs')
await import('./reconcile-window.mjs')
await import('./registry-review.mjs')
const payaiSolana = (await import('./payai-solana-check.mjs'))
payaiSolana.verify()
await import('./payai-coverage.mjs')
