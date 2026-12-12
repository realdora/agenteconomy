// Offline consistency checks for the recorded observations, without RPC or Dune.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const load=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)))
const {timeline,polygon,split,polygonSupported,pieSupported,bnb,base,receipts,archivedPieverse}=load('facilitator-followup.json')
const old=load('polygon.json')
const byDay=(rows,day)=>rows.find(r=>r.day===day)
const sum=values=>values.reduce((a,b)=>a+b,0)
const utcDay=seconds=>new Date(seconds*1000).toISOString().slice(0,10)
function boundary(time,l,r){
  const t=Date.parse(time)/1000
  assert.equal(l[0]+1,r[0])
  assert.ok(l[1]<t && t<=r[1])
}

// On Dec 7 only the 19 addresses with a nonzero daily delta were sampled intraday.
const [,start,end]=old.nonces
const cohort=Object.keys(start)
const listed=polygonSupported.signers['eip155:137'].map(s=>s.toLowerCase())
assert.equal(cohort.length,24)
assert.deepEqual(new Set(listed),new Set(old.signers))
assert.equal(new Set(listed).size,8)
assert.ok(listed.every(s=>cohort.includes(s)))
const active=cohort.filter(s=>end[s]>start[s])
assert.equal(active.length,19)
const [stop,six]=split.times
assert.equal(stop.utc,'2026-12-07T14:08:00Z')
assert.equal(six.utc,'2026-12-07T06:00:00Z')
for(const t of split.times){
  boundary(t.utc,t.l,t.r)
  assert.deepEqual(new Set(Object.keys(t.nonces)),new Set(active))
}
for(const s of cohort){
  assert.ok(start[s]<=end[s])
  if(start[s]===end[s])continue
  assert.ok(start[s]<=six.nonces[s] && six.nonces[s]<=end[s])
  assert.equal(stop.nonces[s],end[s])
}
const late=active.filter(s=>end[s]>six.nonces[s])
assert.equal(late.length,8)
assert.ok(late.every(s=>!listed.includes(s)))
assert.equal(sum(late.map(s=>end[s]-six.nonces[s])),15201)
assert.equal(sum(cohort.map(s=>end[s]-start[s])),27274)
assert.equal(byDay(timeline,'2026-12-07').polygon,27274)
for(const row of old.nonces.slice(3))assert.deepEqual(row,end)
assert.deepEqual(polygon.latest,end)
assert.equal(polygon.n,98918404)
assert.equal(new Date(polygon.t*1000).toISOString(),'2026-12-12T13:45:20.000Z')

assert.deepEqual(pieSupported.signers['eip155:*'].map(s=>s.toLowerCase()),base.pie)
assert.equal(receipts.from,base.pie[0])
assert.equal(receipts.chain,8453)
assert.equal(base.now[1],0)
assert.equal(bnb.secondAddressNonce,0)
const median=rows=>rows.map(r=>r.pieverse).sort((a,b)=>a-b)[3]
assert.equal(median(timeline.slice(0,7)),0)
assert.equal(median(timeline.slice(8,15)),4)
for(const row of bnb.rows)boundary(row.day,row.l,row.r)
for(const row of base.rows)boundary(row.day,...row.headers)
function delta(rows,day,key){
  const next=utcDay(Date.parse(day)/1000+86400)
  return byDay(rows,next)[key]-byDay(rows,day)[key]
}
for(const day of ['2026-11-18','2026-11-19',...timeline.slice(15).map(r=>r.day)]){
  const count=delta(bnb.rows,day,'nonce')
  assert.equal(count,byDay(timeline,day).pieverse)
  if(byDay(archivedPieverse,day))assert.equal(count,byDay(archivedPieverse,day).daily)
}
assert.equal(byDay(timeline,'2026-11-18').pieverse,5511)
assert.equal(sum(timeline.slice(15).map(r=>r.pieverse)),15)
const {txs}=receipts
assert.equal(txs.length,25)
assert.equal(new Set(txs.map(tx=>tx.hash)).size,25)
const first=byDay(base.rows,'2026-12-05').count
for(const [i,tx] of txs.entries()){
  assert.equal(tx.nonce,first+i)
  assert.match(tx.hash,/^0x[0-9a-f]{64}$/)
  assert.equal(tx.success,true)
  assert.deepEqual(tx.legs,[{asset:'0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',units:'2000',same:false,zero:false}])
}
for(const {day} of timeline.slice(15)){
  const count=delta(base.rows,day,'count')
  assert.equal(txs.filter(tx=>utcDay(tx.timestamp)===day).length,count)
  if(count)assert.equal(byDay(archivedPieverse,day).transferTx,count)
}
assert.equal(byDay(base.rows,'2026-12-12').count,first+25)
console.log('Verified Polygon cohort, Pieverse daily counts and 25 Base receipts (50,000 micro-USDC).')
