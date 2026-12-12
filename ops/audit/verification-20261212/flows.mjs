import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {baseFlows} from '../../../scripts/quality/base-flows.mjs'
const read=name=>JSON.parse(readFileSync(new URL(name+'.json',import.meta.url)))
const batch=read('rechecked')
const flows=baseFlows(batch)
const byHash=new Map(batch.transactions.map(t=>[t.hash,t]))
const sources=new Set()
const usdc='0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'
function check(hash,sender,block,success,logs,blockHash){
  const t=byHash.get(hash)
  assert(t && t.sender===sender && t.block===block && t.success===success,hash)
  if(blockHash)assert.equal(t.blockHash,blockHash)
  const normalize=l=>[l.src??l.from,l.dst??l.to,String(l.units??l.usdc)]
  const legs=rows=>rows.filter(l=>!l.token||l.token===usdc).map(normalize)
  assert.deepEqual(legs(t.logs),legs(logs))
  sources.add(hash)
}
for(const t of read('receipts').base)check(t.hash,t.address,t.block,t.status==='0x1',t.usdcLogs)
for(const name of ['DayDreams','PayAI']){
  const wallet=read(name)
  for(const t of wallet.transactions)check(t.hash,wallet.sender,t.block,t.success,t.logs)
}
for(const b of read('tracked'))for(const t of b.txs)check(t.hash,t.sender,b.block,t.success,t.logs,b.hash)
assert.equal(sources.size,batch.transactions.length)
const groups=Object.groupBy(flows,t=>t.kind)
assert.deepEqual(Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,v.length])),
  {single:108,'mixed-assets':2,'no-usdc':3,'equal-route':2,'self-or-zero':1})
const route=groups['equal-route'][0]
assert.equal(route.gross,'2000')
assert.equal(route.terminal,'1000')
const cohort=read('DayDreams').transactions.map(t=>flows.find(r=>r.hash===t.hash))
const direct=cohort.filter(t=>t.kind==='single')
assert.equal(cohort.length,69)
assert.equal(direct.length,67)
assert.equal(direct.reduce((n,t)=>n+BigInt(t.source),0n),65371005n)
export const example={activity:cohort.length,transfers:direct.length,route,mixed:groups['mixed-assets'][0]}
for(const flow of groups['mixed-assets']){
  const t=byHash.get(flow.hash)
  const [a,b,c]=t.logs
  assert.equal(c.token,'0xe57e601c06689d3e2bf7db7bebb14b4ff28400c6')
  assert(a.dst===b.src && c.src===a.dst && c.dst===a.src)
  const [symbol,name,decimals]=read('asset'+t.block)
  const decode=hex=>Buffer.from(hex.slice(130),'hex').toString().replace(/\0+$/,'')
  assert.deepEqual([decode(symbol),decode(name),Number(decimals)],['MRDN','Meridian',18])
}
