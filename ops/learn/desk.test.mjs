import test from 'node:test'
import assert from 'node:assert/strict'
import {sources} from '../../scripts/commerce/sources.mjs'
import {plan,leads,standards,signal,weeklyLeads,sourceHealth,discoveryInput} from './desk.mjs'
test('Thursday catches a missed Tuesday, retries failed sources, and skips healthy checks',()=>{
  const ok={date:'2026-12-15',incomplete:false}
  assert.equal(plan(null,'2026-12-17',true),'weekly')
  assert.equal(plan(ok,'2026-12-17',true),'reuse')
  assert.equal(plan({...ok,incomplete:true},'2026-12-17',true),'retry')
  assert.equal(plan({date:'2026-12-17'},'2026-12-22',true),'weekly')
  assert.equal(plan(ok,'2026-12-17',false),'weekly')
})
test('filter untrusted origins, old duplicates and already cited items while retaining revisions',()=>{
  const item={url:'https://www.shopify.com/news/test',source:'shopify',kind:'new'}
  const revision={...item,kind:'revision'}
  assert.equal(leads([item,item,{...item,url:'https://example.org/news/test'}],[]).length,1)
  assert.equal(leads([item],[item]).length,0)
  assert.equal(leads([item,revision],[item])[0].kind,'revision')
})
test('only consecutive fresh scans with denominators can produce a comparison',()=>{
  const row={date:'2026-12-07',scanned:100,counts:{ucp:9}}
  const feed={standardsAdoption:{weekly:[{...row,date:'2026-11-30'},row]}}
  assert.match(signal(feed,'2026-12-14'),/9.00%/)
  assert.equal(signal(feed,'2026-12-21'),null)
  assert.equal(signal({...feed,staleSections:['standardsAdoption']},'2026-12-14'),null)
  row.scanned=0
  assert.equal(signal(feed,'2026-12-14'),null)
})
test('failed protocol reads keep the previous reference and cannot claim a new release',async()=>{
  const date='2026-12-01T10:00:00Z'
  const load=async()=>JSON.stringify([{sha:'a'.repeat(40),commit:{committer:{date}},tag_name:'v2',published_at:date}])
  const first=await standards({},load)
  const next=await standards({...first,UCP:{version:'v1'}},load)
  assert.equal(next.UCP.status,'changed')
  assert.equal(next.x402.status,'unchanged')
  const failed=await standards(next,async()=>{throw Error()})
  assert.equal(failed.AP2.status,'unavailable')
  assert.equal(failed.AP2.url,next.AP2.url)
})

test('only unavailable protocols are requested during the retry slot',async()=>{
  const data={sha:'b'.repeat(40),commit:{committer:{date:'2026-12-14T07:00:00Z'}},tag_name:'v3',published_at:'2026-12-14T07:00:00Z'}
  const before=await standards({},async()=>JSON.stringify([data]))
  before.AP2.status='unavailable'
  before.UCP.status='changed'
  const reads=[]
  const result=await standards(before,async target=>{reads.push(target.url);return JSON.stringify([data])},true)
  assert.equal(reads.length,1)
  assert.match(reads[0],/google-agentic-commerce/)
  assert.equal(result.AP2.status,'unchanged')
  assert.equal(result.UCP.status,'changed')
  assert.equal(result.x402,before.x402)
})

test('old inventory and initial imports stay out of this week’s new commerce leads',()=>{
  const row=(date,kind)=>({date,kind})
  const added=row('2026-12-14','new'),revised=row('2026-12-15','revision'),first=row('2026-12-14','baseline')
  const rows=[row('2026-12-13','new'),added,revised,first,row('2026-12-20','new')]
  assert.deepEqual(weeklyLeads(rows,'2026-12-17'),{added:[added],revised:[revised],baseline:[first]})
})

test('missing or stale company sources do not count as successful reads',()=>{
  const sourcesState=Object.fromEntries(sources.map(s=>[s.id,{lastSuccess:'2026-12-15'}]))
  const state={date:'2026-12-15',sources:sourcesState}
  assert.deepEqual(sourceHealth(state,'2026-12-17').failed,[])
  delete sourcesState[sources[0].id]
  sourcesState[sources[1].id].lastSuccess='2026-12-13'
  sourcesState[sources[2].id].error='http-404'
  const result=sourceHealth(state,'2026-12-17')
  assert.equal(result.failed.length,3)
  assert.equal(result.total,sources.length)
  const retry=discoveryInput(state,'retry','2026-12-17')
  assert.deepEqual(sources.filter(s=>retry.sources[s.id]?.error).map(s=>s.id),sources.slice(0,3).map(s=>s.id))
  assert.equal(retry.sources[sources[2].id].error,'http-404')
  assert.equal(sourcesState[sources[0].id],undefined)
})
