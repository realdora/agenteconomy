import test from 'node:test'
import assert from 'node:assert/strict'
import {walkMcp,namesDigest} from './registry-walk.mjs'
import {complete,inspect} from './sources.mjs'
import {hostWeek,reconcileWithRegistry,parseAcpRows,addDays} from '../coverage/lib.mjs'
import {readFileSync} from 'node:fs'

const page=(name,nextCursor)=>({metadata:{count:1,nextCursor},servers:[{server:{name}}]})
test('MCP can go beyond old page 400 and requires a terminal page',async()=>{
  let n=0
  const p=()=>page('server'+(++n),n<401?String(n):null)
  assert.deepEqual(await walkMcp(p),{count:401,pages:401,exhausted:true,sha256:namesDigest(Array.from({length:401},(_,i)=>'server'+(i+1)))})
  n=0
  await assert.rejects(walkMcp(p,400),/limit/)
})
test('MCP rejects loops, partial pages and duplicate listings',async()=>{
  await assert.rejects(walkMcp(c=>page(c||'one','next')),/stalled/)
  await assert.rejects(walkMcp(c=>page('one',c?null:'next')),/duplicate/)
  await assert.rejects(walkMcp(()=>({servers:[]})),/metadata/)
})
test('registry uses its own cutoff and compares the last row when complete',()=>{
  const rows=[{day:'2026-12-09',agents:1280},{day:'2026-12-10',agents:616}]
  const day='2026-12-10T12:00:23Z'
  assert.deepEqual(complete(rows,day,'2026-12-12'),[rows[0]])
  const ext=[{day:'2026-12-10',total:1268}]
  assert.equal(reconcileWithRegistry(ext,rows,day).compared,0)
  assert.equal(reconcileWithRegistry(ext,rows,'2026-12-11').mismatches.length,1)
})
test('a repeated sixth-place host can lead the week, missing days suppress summary',()=>{
  const rows=Array.from({length:7},(_,i)=>Array.from({length:6},(_,j)=>({
    day:addDays('2026-11-01',i),source:j===5?'common':i+'-'+j,registered:10-j
  }))).flat()
  assert.equal(hostWeek(rows,'','2026-11-07').largestRegistered,35)
  assert.equal(hostWeek(rows.slice(6),'','2026-11-07'),null)
  assert.throws(()=>parseAcpRows([{jobs_created:null}]))
})
const read=k=>JSON.parse(readFileSync(new URL('../../public/'+k+'.json',import.meta.url)))
test('inconsistent cross-feed summaries cannot appear as confirmed',()=>{
  const d=read('data'), w=read('web-sources'), e=read('coverage-extensions'), t=read('tempo-data')
  // The extension may lag x402. Corrupt the same complete day the view uses.
  const today=d.meta.queries.x402Daily.executedAt.slice(0,10)
  const latest=d.x402.daily.at(-1)
  const before=inspect(d,w,e,t,today)
  assert.ok(before.shares.length>0)
  assert.equal(before.shares.reduce((n,r)=>n+r.count,0),latest.txs)
  e.acpV2.daily.push(e.acpV2.daily.at(-1))
  e.erc8004Sources.reconcile.mismatches=[{day:'invalid'}]
  d.x402.recentFacilitators.find(r=>r.day===latest.day).txs++
  const q=inspect(d,w,e,t,today)
  assert.equal(q.acp,null)
  assert.equal(q.host,null)
  assert.equal(q.shares.length,0)
  assert.ok(q.errors.includes('contract.x402Reconcile'))
  assert.equal(new Set(q.sources.map(r=>r.id)).size,q.sources.length)
})
test('MCP must have a plausible page count, a digest and a terminal page',()=>{
  const d=read('data'), w=read('web-sources'), e=read('coverage-extensions'), t=read('tempo-data')
  const today=addDays(e.acpV2.asOf,1)
  const count=w.agentSupply.officialMcpServers
  const verify=walk=>{w.agentSupply.walk=walk;return inspect(d,w,e,t,today).mcp}
  const walk={count,pages:Math.ceil(count/100),sha256:'1'.repeat(64),exhausted:true}
  assert.equal(verify(walk),true)
  assert.equal(verify({...walk,pages:walk.pages-1}),false)
  assert.equal(verify({...walk,sha256:undefined}),false)
  assert.equal(verify({...walk,exhausted:false}),false)
})

test('Bazaar evidence ties raw pagination and distinct URLs to publication status',()=>{
  const d=read('data'), w=read('web-sources'), e=read('coverage-extensions'), t=read('tempo-data')
  const cat=w.x402Services, today=cat.asOf.slice(0,10)
  Object.assign(cat,{reportedTotal:50791,returnedListings:50791,totalListings:50790,uniqueProviders:3932,duplicateListings:1,duplicateOffset:50000,unreturnedListings:0})
  const proof={limit:1000,pages:Math.ceil(cat.reportedTotal/1000),total:cat.reportedTotal,
    headRechecked:true,distinctUrls:cat.totalListings,sha256:'f'.repeat(64),crossWidth:90}
  const verify=patch=>{
    cat.walk={...proof,...patch}
    return inspect(d,w,e,t,today)
  }
  w.staleSections=['x402Services']
  const result=verify({})
  assert.deepEqual(result.errors,[])
  assert.equal(result.sources.find(r=>r.id==='x402Services').freshness,'review')
  for(const broken of [{pages:0},{crossWidth:100},{total:0},{distinctUrls:0},{headRechecked:false},{sha256:''}])
    assert.ok(verify(broken).errors.includes('Bazaar catalog evidence inconsistent'))
})

test('historical Smithery and unavailable ACP do not mark fresh MCP or launches as old',()=>{
  const w=read('web-sources')
  const today='2026-12-17'
  w.agentSupply.smitheryAsOf='2026-10-30T00:00:00Z'
  w.virtuals.launchedAsOf='2026-12-17T00:00:01Z'
  w.virtuals.acpAsOf='2026-12-12T00:00:01Z'
  w.virtuals.staleParts=['registrations','aggregates']
  w.staleSections=['virtuals']
  const q=inspect(read('data'),w,read('coverage-extensions'),read('tempo-data'),today)
  const src=id=>q.sources.find(s=>s.id===id)
  assert.equal(src('smithery').publication,'historical')
  assert.equal(src('smithery').asOf,w.agentSupply.smitheryAsOf)
  assert.equal(src('agentSupply').publication,'snapshot')
  assert.equal(src('virtuals').publication,'snapshot')
  assert.equal(src('virtualsRegistrations').publication,'previous snapshot')
  assert.equal(src('virtualsAggregates').publication,'historical')
  assert.equal(src('virtualsAggregates').asOf,w.virtuals.aggregates.asOf)
  assert(!q.issues.some(i=>i.includes('aggregates')||i.includes('virtualsAggregates')))
  assert(!q.issues.some(i=>i.includes('smithery')))
})
test('a larger Bazaar tail gap needs a second matching, complete URL census',()=>{
  const d=read('data'), w=read('web-sources'), e=read('coverage-extensions'), t=read('tempo-data')
  const hash='f'.repeat(64), total=53018, returned=53008
  const confirmation={limit:990,sha256:hash,pages:54,returned,total}
  Object.assign(w.x402Services,{reportedTotal:total,totalListings:returned,returnedListings:returned,
    duplicateListings:0,unreturnedListings:10,walk:{limit:970,sha256:hash,pages:55,total,
      headRechecked:true,tailRechecked:true,emptyNext:true,distinctUrls:returned,confirmation}})
  const check=()=>inspect(d,w,e,t,'2026-12-20').errors
  assert.deepEqual(check(),[])
  for(const bad of [{sha256:'b'.repeat(64)},{pages:0},{limit:970},{returned:total},{total:returned}]){
    w.x402Services.walk.confirmation={...confirmation,...bad}
    assert.ok(check().includes('Invalid Bazaar page reconciliation'))
  }
})
