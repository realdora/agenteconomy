import test from 'node:test'
import assert from 'node:assert/strict'
import {healthyFeeds} from './fixtures/healthy-feeds.mjs'
import {buildTarget,inspectPublication,clocks,nextCheck,readPage,view} from './bazaar-publication.mjs'

const H=3600000, now=Date.parse('2026-12-30T06:00:00Z')
const iso=h=>new Date(now+h*H).toISOString()
const headSha='a'.repeat(40)
const event={name:'Update Dashboard',id:10,conclusion:'success',completedAt:iso(0),headSha}
const base=healthyFeeds(iso(-1)).web
base.x402Services.top2ListingSharePct=9
const board=`<details data-source="x402Services"><summary><strong>5,000</strong></summary>
  <div>Reported by Coinbase · <time datetime="${iso(-1)}">Dec 30 · 05:00 UTC</time></div>
  <b>100</b> provider domains<p>Domain scan · <time datetime="${iso(-1)}">Dec 30 · 05:00 UTC</time></p>
  <p>Top two domains · <b>9%</b> of listings</p></details>`
const stats=`<span>As of <time dateTime="${iso(-1)}">December 30, 2026</time></span>
  <div class="stat-lead"><div>Service listings</div><strong>5,000</strong><small>Reported by Coinbase</small></div>
  <table class="stat-facts"><caption><time dateTime="${iso(-1)}">Domain scan · December 30, 2026</time></caption>
  <tr><th>Provider domains</th><td>100</td></tr><tr><th>Top two domains’ share</th><td>9%</td></tr></table>`
const request=(site=stats,dash=board,web=base)=>async url=>{
  if(url.includes('raw.githubusercontent.com')){
    assert.ok(url.includes('/'+headSha+'/public/'))
    return Response.json(base)
  }
  if(url.includes('/stats/'))return new Response(site)
  if(url.includes('/agent-supply'))return new Response(dash)
  return Response.json(web)
}
test('publication reads real page rows and only accepts a successful dashboard commit', async()=>{
  for(const other of [{headSha:'https://fake.example'}, {conclusion:'cancelled'}, {name:'Update Web Sources'}])
    assert.equal(buildTarget({...event,...other},null),null)
  const {publication,issues}=await inspectPublication(buildTarget(event),now,{fetcher:request()})
  assert.deepEqual(issues,[])
  assert.equal(publication.expected.total,5000)
  assert.equal(Object.keys(publication.readings).length,4)
  assert.equal(publication.recheckAt,null)
  for(const row of Object.values(publication.readings))assert.deepEqual(row,view(base))
  assert.equal(readPage('<script>'+stats+'</script>',true),null)
  assert.equal(readPage('<template>'+board+'</template>'),null)
})

test('an incorrect visible date cannot hide behind accurate machine-readable tags',async()=>{
  const header='<time datetime="2026-12-30">Dec 30</time>'
  const row=board.replace('<summary>','<summary>'+header)
  assert.deepEqual(readPage(row),view(base))
  assert.deepEqual(readPage(row.replaceAll('Dec 30','Dec 30, 2026')),view(base))
  for(const broken of [row.replace('Dec 30','Dec 29'),row.replace('05:00 UTC','05:01 UTC'),
    row.replace('Domain scan · <time datetime="'+iso(-1)+'">Dec 30','Domain scan · <time datetime="'+iso(-1)+'">Dec 28')]){
    const {issues}=await inspectPublication(buildTarget(event),now,{fetcher:request(stats,broken)})
    assert.deepEqual(issues.map(i=>i.id),['publish.bazaar.dashboardPage'])
  }
})
test('old cached page has two hours. An unrelated refresh cannot reset the original deadline',async()=>{
  const stale=stats.replaceAll(iso(-1),iso(-2)).replace('5,000','4,500')
  const fetcher=request(stale)
  const initial=await inspectPublication(buildTarget(event),now,{fetcher})
  assert.deepEqual(initial.issues,[])
  assert.equal(initial.publication.recheckAt,iso(2))
  const later=buildTarget({...event,id:11,completedAt:iso(1)},initial.publication)
  const retry=await inspectPublication(later,now+1.9*H,{fetcher})
  assert.deepEqual(retry.issues,[])
  assert.equal(retry.publication.recheckAt,iso(2))
  const due=await inspectPublication(retry.publication,now+2*H,{fetcher})
  assert.deepEqual(due.issues.map(i=>i.id),['publish.bazaar.stats'])
  assert.match(due.issues[0].detail,/5000.*4500/)
  const restored=await inspectPublication(due.publication,now+2.01*H,{fetcher:request()})
  assert.deepEqual(restored.issues,[])
  assert.deepEqual(restored.publication.pending,{})
})
test('same-clock wrong figures alert immediately. An older valid source is allowed to propagate',async()=>{
  const bad=structuredClone(base)
  bad.x402Services.walk.sha256='bad'
  const {issues}=await inspectPublication(buildTarget(event),now,{fetcher:request(
    stats.replace('5,000','4,999'),board.replace('>100<','>90<'),bad)})
  assert.deepEqual(issues.map(i=>i.id).sort(),['dashboardFeed','dashboardPage','stats','webFeed'].map(k=>'publish.bazaar.'+k))
  const broken=await inspectPublication(buildTarget(event),now,{fetcher:request(stats.replace('9%','55%'))})
  assert.equal(broken.issues[0].id,'publish.bazaar.stats')
  const absent=await inspectPublication(buildTarget(event),now,{fetcher:async()=>{throw Error('offline')}})
  assert.equal(absent.publication.recheckAt,iso(2))
  assert.equal(absent.issues.length,0)
})
test('12h completion watch is distinct from 24h official deadline and publication recheck',()=>{
  const events={'Update Web Sources':{id:301,trigger:'schedule',startedAt:iso(-2),completedAt:iso(-1)}}
  const c=clocks(events,base,{completedAt:iso(-16)},now)
  assert.equal(c.gapMinutes,900)
  assert.equal(c.nominal,iso(-6))
  const seen=clocks(events,{...base,x402CatalogCheck:{runId:'300'}},c,now)
  assert.equal(seen.receipt,'unmatched')
  assert.equal(clocks(events,{...base,x402CatalogCheck:{runId:'301'}},seen,now).receipt,'matched')
  assert.equal(c.watch,false)
  assert.equal(c.officialDue,iso(23))
  assert.equal(nextCheck({bazaarClock:c},now),now+11*H)
  assert.equal(clocks(events,null,c,now+11*H).watch,true)
  assert.equal(nextCheck({bazaarClock:c},now+11*H),now+23*H)
  assert.equal(nextCheck({bazaarClock:c},now+23*H),null)
  assert.equal(nextCheck({bazaarClock:c,bazaarPublication:{recheckAt:iso(2)}},now),now+2*H)
})

import {inspectRelease} from './check-web-release.mjs'
test('invalidate only stale website copies after the expected Dashboard release',async()=>{
  assert.equal(await inspectRelease(base,request()),'current')
  assert.equal(await inspectRelease(base,request(stats.replace('5,000','4,999'))),'refresh')
  assert.equal(await inspectRelease(base,request('')),'refresh')
  const bad=async()=>Response.json({})
  assert.equal(await inspectRelease(base,bad),'waiting-for-dashboard')
  assert.equal(await inspectRelease(base,url=>url.endsWith('to/web-sources.json')&&
    url.startsWith('https://agenteconomy.')?bad():request()(url)),'refresh')
  await assert.rejects(inspectRelease({},request()))
  await assert.rejects(inspectRelease(base,async()=>new Response('',{status:500})))
})
