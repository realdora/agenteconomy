// Reconstruct the repository version available at each UTC watchdog cutoff
// from first-parent Git commit times. No requests, notification delivery or writes.
import {execFileSync} from 'node:child_process'
import {inspectFeeds} from '../monitor/core.mjs'
import assert from 'node:assert/strict'
const pin='9c3e55403e12a9685892ef9d06ad9bc4ddc56ee4'
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:8*1024**2})
const history=git('log','--first-parent','--format=%ct %H',pin,'--','public/data.json').trim().split('\n').map(line=>{
  const [stamp,commit]=line.split(' ')
  return {time:Number(stamp)*1000,commit}
})
const checks=[]
let observations={}
for(let t=Date.parse('2026-09-23T07:17:00Z');t<=Date.parse('2026-10-06T07:17:00Z');t+=86400000){
  const {commit}=history.find(x=>x.time<=t)
  const canonical=JSON.parse(git('show',commit+':public/data.json'))
  const result=inspectFeeds({canonical},observations,t)
  observations=result.observations
  const flags=result.issues.map(i=>i.id).filter(k=>['coverage.x402Daily','gap.x402Daily','source.x402Daily','source.main'].includes(k))
  checks.push({at:new Date(t).toISOString(),commit,updatedAt:canonical.updatedAt,execution:canonical.meta.queries.x402Daily.executedAt,latestRow:canonical.x402.daily.at(-1)?.day,flags})
}
const incident=checks.filter(c=>c.at>='2026-09-24'&&c.at<'2026-10-04')
assert.equal(incident.length,10)
assert(incident.every(c=>c.flags.includes('coverage.x402Daily')))
console.log(JSON.stringify({pin,scope:'Simulated UTC checks on Git versions. Only selected main and x402 freshness flags. No delivery evidence.',checks},null,2))
