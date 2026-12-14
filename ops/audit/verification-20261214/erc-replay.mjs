// Read-only replay. Requires local Git history, no query or remote access.
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {blocksRegistryChange,checkRegistryFold,registryHistory} from '../../../scripts/dune/registry-history.mjs'
import {foldRegistryWindow} from '../../../scripts/dune/baseline-lib.mjs'

const cwd=fileURLToPath(new URL('../../../',import.meta.url))
const git=(commit,file)=>JSON.parse(execFileSync('git',['show',commit+':'+file],{cwd,maxBuffer:16000000}))
const base=commit=>git(commit,'scripts/dune/baselines.json').erc8004Registry
const feed=git('1704fc5','public/data.json')
const ext=git('1704fc5','public/coverage-extensions.json')
const h=registryHistory(base('1704fc5'),feed.erc8004Registry,ext.erc8004Sources)
assert.equal(h.comparedDays,250)
assert.equal(h.matchedDays,243)
assert.equal(h.missing.length,0)
assert.equal(blocksRegistryChange(h,h.through),true)
const july=git('c7b2d7e','public/data.json').erc8004Registry
assert.equal(july.asOf,'2026-07-04T07:52:43.20555Z')
assert.equal(base('c7b2d7e').cutoff,'2026-07-05')
assert.deepEqual(base('c7b2d7e').daily.at(-1),{day:'2026-07-04',agents:1203})
for(const [rows,key,prior] of [[feed.erc8004Registry.daily,'agents',10886],[ext.erc8004Sources.daily,'total',10266]]){
  const sum=(start,end)=>rows.filter(r=>r.day>=start&&r.day<end).reduce((n,r)=>n+r[key],0)
  assert.equal(sum('2026-11-28','2026-12-05'),prior)
  assert.equal(sum('2026-12-05','2026-12-12'),9387)
}
const transitions=JSON.parse(readFileSync(new URL('erc-transitions.json',import.meta.url)))
assert.deepEqual(Object.keys(transitions),h.mismatches.map(r=>r.day))
for(const row of h.mismatches){
  assert.ok(row.reviewed)
  for(const field of ['registry','sources']){
    for(const entry of transitions[row.day][field]){
      const r=field==='registry'?git(entry.commit,'public/data.json').erc8004Registry:git(entry.commit,'public/coverage-extensions.json').erc8004Sources
      const found=r.daily.find(d=>d.day===row.day)
      assert.equal(found.agents??found.total,entry.count)
    }
  }
}

const before=base('facb128^'), after=base('facb128')
const bySource=foldRegistryWindow(before,ext.erc8004Sources.recentRows.map(r=>({
  block_date:r.day,blockchain:r.chain,registered:r.registered
})),after.cutoff)
const differences=(left,right,key)=>{
  const prior=new Map(right.map(x=>[x[key],x.agents]))
  const items=left.map(x=>[x[key],x.agents-(prior.get(x[key])??0)])
  for(const [id,n] of prior)if(!left.some(x=>x[key]===id))items.push([id,-n])
  return Object.fromEntries(items.filter(([,n])=>n))
}
const days=differences(after.daily,bySource.daily,'day')
const chains=differences(after.chains,bySource.chains,'name')
assert.deepEqual(days,{'2026-11-28':208,'2026-11-29':213,'2026-11-30':199})
assert.deepEqual(chains,{Elysium:620})
assert.equal(after.totalAgents-bySource.totalAgents,620)
assert.throws(()=>checkRegistryFold(before,after,ext),/mismatch/)
for(const commit of ['0d9b500','d1647f1','9b81d62'])
  checkRegistryFold(base(commit+'^'),base(commit),ext)
console.log({from:before.cutoff,untilExclusive:after.cutoff,days,chains,matchedSubsequentFolds:3})
