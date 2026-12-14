import test from 'node:test'
import assert from 'node:assert/strict'
import {plan,leads,standards,signal} from './desk.mjs'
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
