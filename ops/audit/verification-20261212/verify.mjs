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
