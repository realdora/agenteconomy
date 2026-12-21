// Offline repair only. No Dune execution, RPC calls or writes to public/.
// Usage: node elysium.mjs [local RPC JSON] > /tmp/coverage-extensions.json
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {archive} from '../verification-20261214/dune/verify.mjs'
import {rollupSources} from '../../../scripts/coverage/lib.mjs'
import {registryHistory,requireReviewedHistory,explainHistory} from '../../../scripts/dune/registry-history.mjs'

const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)))
const days=['2026-11-28','2026-11-29','2026-11-30']
const bounds=[11867024,12492057,13270779,14084456]
const topic='0xca52e62c367d81bb2e328eb795f7c7ba24afb478408a26c0e201d155c449bc4a'
const compare=(a,b)=>a.day.localeCompare(b.day)||a.contract.localeCompare(b.contract)||a.source.localeCompare(b.source)
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex')

// Match erc8004-sources-window.sql including the long-tail owner upper bound.
function bucket(data){
  assert.match(data,/^0x(?:[a-f0-9]{64}){2,}$/)
  const size=Number('0x'+data.slice(66,130))
  assert.equal(Number('0x'+data.slice(2,66)),32)
  assert.equal(data.length,130+64*Math.ceil(size/32))
  const uri=Buffer.from(data.slice(130,130+size*2),'hex').toString()
  if(!uri)return '(empty)'
  if(/^https?:\/\//.test(uri)){
    const host=uri.match(/^https?:\/\/([^/?#]+)/)?.[1]
    assert.ok(host)
    return host.toLowerCase()
  }
  if(uri.startsWith('ipfs'))return 'ipfs'
  if(uri.startsWith('data:'))return 'data:'
  if(uri.startsWith('ar://'))return 'arweave'
  return '(other)'
}

export function evidence(raw){
  assert.equal(raw.topic,topic)
  assert.deepEqual(raw.boundaries,bounds)
  const keys=new Set(), txs=new Set(), groups=new Map(), pooled=new Map(), records=[]
  for(const log of raw.output){
    const i=days.indexOf(log.day)
    assert(i>=0&&Number(log.blockNumber)>=bounds[i]&&Number(log.blockNumber)<bounds[i+1])
    assert.equal(new Date(Number(log.blockTimestamp)*1000).toISOString().slice(0,10),log.day)
    assert.equal(log.removed,false)
    assert.match(log.transactionHash,/^0x[a-f0-9]{64}$/)
    assert.match(log.logIndex,/^0x[a-f0-9]+$/)
    assert.match(log.address,/^0x[a-f0-9]{40}$/)
    assert.equal(log.topics.length,3)
    assert.equal(log.topics[0],topic)
    assert.match(log.topics[2],/^0x[a-f0-9]{64}$/)
    const key=log.transactionHash+'/'+Number(log.logIndex)
    assert(!keys.has(key))
    keys.add(key)
    txs.add(log.transactionHash)
    const source=bucket(log.data)
    const label=JSON.stringify([log.day,log.address,source])
    const row=groups.get(label)??{day:log.day,chain:'elysium',contract:log.address,source,registered:0,owners:new Set()}
    row.registered++
    row.owners.add(log.topics[2])
    groups.set(label,row)
    records.push([key,log.blockHash,log.address,log.topics,log.data])
  }
  assert.equal(keys.size,620)
  assert.equal(txs.size,620)
  for(const row of groups.values()){
    const source=row.registered<3?'(long tail)':row.source
    const key=JSON.stringify([row.day,row.contract,source])
    const r=pooled.get(key)??{...row,source,registered:0,owners:0}
    r.registered+=row.registered
    r.owners+=row.owners.size
    pooled.set(key,r)
  }
  return {chainId:99901,bounds,topic,events:records.length,
    sha256:hash(records.sort(([a],[b])=>a<b?-1:a>b?1:0)),rows:[...pooled.values()].sort(compare)}
}

export function repair(input,base,registry,proof){
  const out=structuredClone(input), section=out.erc8004Sources
  const daysOnly=r=>days.includes(r.day)
  assert.deepEqual(proof,read('elysium.json'))
  const rows=proof.rows
  assert.equal(rows.reduce((n,r)=>n+r.registered,0),620)
  assert.equal(proof.chainId,99901)
  assert.equal(proof.topic,topic)
  assert.deepEqual(proof.bounds,bounds)
  assert(rows.every(r=>daysOnly(r)&&r.chain==='elysium'&&Number.isSafeInteger(r.registered)&&r.registered>0&&Number.isSafeInteger(r.owners)&&r.owners>=0&&r.owners<=r.registered))
  const old=section.recentRows.filter(r=>daysOnly(r)&&r.chain==='elysium')
  if(old.length)assert.deepEqual(old.sort(compare),rows)
  const other=section.recentRows.filter(r=>daysOnly(r)&&r.chain!=='elysium')
  const current=section.daily.filter(daysOnly)
  const rolled=rollupSources([...other,...rows],{registry:section.registry})
  assert.deepEqual(current,old.length?rolled:rollupSources(other,{registry:section.registry}))
  const replay=archive('erc').result.rows
  for(const day of days){
    const counts=new Map()
    for(const row of [...other,...rows].filter(x=>x.day===day))
      counts.set(row.chain,(counts.get(row.chain)||0)+row.registered)
    assert.deepEqual(counts,new Map(replay.filter(r=>r.day===day).map(r=>[r.blockchain,r.distinct_events])))
    assert.equal(rolled.find(r=>r.day===day).total,base.daily.find(r=>r.day===day).agents)
  }
  assert(section.last7.from>days.at(-1))
  section.daily=section.daily.map(r=>rolled.find(x=>x.day===r.day)??r)
  if(!old.length) section.recentRows=section.recentRows.flatMap((r,i,a)=>
    daysOnly(r)&&r.day!==a[i+1]?.day?[r,...rows.filter(x=>x.day===r.day)]:[r])
  const h=registryHistory(base,registry,section)
  requireReviewedHistory(h)
  assert(!h.mismatches.some(daysOnly))
  section.reconcile.history=h
  section.reconcile.historicalDifferences=explainHistory(h)
  return out
}

if(import.meta.main){
  const proof=read('elysium.json')
  if(process.argv[2])assert.deepEqual(evidence(JSON.parse(readFileSync(process.argv[2]))),proof)
  const out=repair(read('../../../public/coverage-extensions.json'),read('../../../scripts/dune/baselines.json').erc8004Registry,
    read('../../../public/data.json').erc8004Registry,proof)
  console.log(JSON.stringify(out,null,1))
}
