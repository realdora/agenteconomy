import test from 'node:test'
import assert from 'node:assert/strict'
import seed from './radar-seed.json' with {type:'json'}
import {collectRadar,parseRadar} from './radar.mjs'
import {radarIssues,holes,checkArchive} from './radar-state.mjs'
import {inspectFeeds} from '../../ops/monitor/core.mjs'
import {healthyFeeds} from '../../ops/monitor/fixtures/healthy-feeds.mjs'

const now=Date.parse('2026-12-13T21:00:00Z')
const week=seed.at(-1), missing='2026-11-23'
const make=(date=week.date,counts=week.counts)=>({result:{
  meta:{date,successfulDomains:week.scanned,totalDomains:week.attempted,normalization:'RAW_VALUES'},
  summary_0:counts,
}})
const rows=Object.entries(week.counts).map(([check,value])=>({check,value}))
const prev={meta:make().result.meta,rows,asOf:'2026-12-13T00:00:00Z'}
const none=()=>assert.fail('should not fetch')
test('historical seed retains 22 Git scans plus an exact-date recovery',async()=>{
  checkArchive(seed,now)
  assert.equal(seed.filter(w=>w.commit).length,22)
  assert.equal(seed.length,23)
  assert.deepEqual(holes(seed),[])
  const w=seed.find(w=>w.date===missing)
  assert.deepEqual([w.scanned,w.counts.ucp,w.counts.acp,w.counts.ap2],[114182,5709,37,5])
  const s=await collectRadar(prev,none,now)
  assert.deepEqual(radarIssues(s,now),[])
  assert.equal(s.prevMonth.date,'2026-11-09')
  assert.deepEqual(await collectRadar(s,none,now),s)
})
test('repeat scan after Monday retries within a day rather than caching another six days',async()=>{
  const mon=Date.parse('2026-12-14T06:00:00Z')
  let calls=0
  const s=await collectRadar(prev,()=>{calls++;return make()},mon)
  const again=await collectRadar(s,()=>{calls++;return make()},mon+6*36e5)
  assert.equal(calls,1)
  const next=await collectRadar(again,()=>make('2026-12-14'),mon+24*36e5)
  assert.equal(next.weekly.length,24)
  assert.equal(next.prevMonth.date,'2026-11-16')
  assert.equal(next.meta.date,'2026-12-14')
})
test('backfill never assigns a neighbouring week to a gap or fabricates a comparison',async()=>{
  const p={...prev,weekly:seed.filter(w=>![missing,'2026-11-09'].includes(w.date))}
  let calls=0
  const r=await collectRadar(p,()=>{calls++;return make()},now)
  assert.equal(calls,2)
  assert.deepEqual(holes(r.weekly),['2026-11-09',missing])
  assert.equal(r.prevMonth,null)
  assert.deepEqual(await collectRadar(r,none,now),r)
  const repaired=await collectRadar(r,url=>make(new URL(url).searchParams.get('date')||week.date),now+864e5)
  assert.deepEqual(holes(repaired.weekly),[])
  assert.equal(repaired.prevMonth.date,'2026-11-09')
})
test('repairs rotate over unavailable dates and preserve errors without losing good scans',async()=>{
  const p={...prev,weekly:seed.slice(3)}
  const r=await collectRadar(p,()=>{throw Error('down')},now)
  assert.equal(r.repair.failed,true)
  const next=await collectRadar(r,url=>make(new URL(url).searchParams.get('date')||week.date),now+864e5)
  assert.deepEqual(holes(next.weekly),[seed[1].date])
})
test('same-week restatement quarantined, regression rejected',async()=>{
  const next=now+864e5
  const r=await collectRadar(prev,()=>make(week.date,{...week.counts,ucp:1}),next)
  assert.equal(r.pendingRevision.counts.ucp,1)
  assert.equal(r.weekly.at(-1).counts.ucp,5832)
  assert.deepEqual(radarIssues(r,next),['revision'])
  await assert.rejects(collectRadar(prev,()=>make('2026-11-30'),next),/backwards/)
})
test('missing is not zero, invalid samples, dates, duplicate and reordered weeks rejected',()=>{
  assert.equal(parseRadar(make(week.date,{...week.counts,ap2:'0'}),now).item.counts.ap2,0)
  for(const n of [null,false,'',-1,week.scanned+1,0.2,undefined])assert.throws(()=>parseRadar(make(week.date,{...week.counts,ap2:n}),now))
  for(const d of ['2026-12-08','2026-12-14','2026-02-31'])assert.throws(()=>parseRadar(make(d),now))
  assert.throws(()=>checkArchive([week,week],now))
  assert.throws(()=>checkArchive(seed.toReversed(),now))
  const bad=make()
  bad.result.meta.normalization='PERCENTAGE'
  assert.throws(()=>parseRadar(bad,now))
})
test('fresh fetch timestamps cannot conceal stale coverage or missing weeks from Worker',async()=>{
  const f=healthyFeeds('2026-12-18T02:00:00Z')
  f.web.standardsAdoption=await collectRadar(prev,none,now)
  f.web.standardsAdoption.asOf='2026-12-18T02:00:00Z'
  f.web.standardsAdoption.weekly=seed.filter(w=>w.date!==missing)
  const ids=inspectFeeds(f,{radarWeek:'2026-12-14'},Date.parse('2026-12-18T03:00:00Z')).issues.map(i=>i.id)
  assert(ids.includes('radar.gap')&&ids.includes('radar.scan')&&ids.includes('radar.regression'))
})
