import { test } from 'node:test'
import assert from 'node:assert/strict'
import { healthyFeeds } from './fixtures/healthy-feeds.mjs'
import { inspectFeeds, inspectRuns, inspectEvents, notificationPlan, reconcileNotices, retainUnobserved, monitorHealthy, WORKFLOWS } from './core.mjs'
const now = Date.parse('2026-09-15T21:00:00Z')
const feeds = () => healthyFeeds('2026-09-15T17:00:00Z')
test('stale chain coverage cannot hide behind a fresh execution or overall timestamp', () => {
  const f = feeds(); f.canonical.updatedAt = new Date(now).toISOString()
  f.canonical.meta.queries.x402Chains.executedAt = new Date(now).toISOString()
  f.canonical.x402.chainsAsOf = '2026-08-19T10:27:46Z'
  assert.ok(inspectFeeds(f, {}, now).issues.some(i => i.id === 'coverage.x402Chains'))
})
test('missing optional source and missing day are visible; missing is not zero', () => {
  const f = feeds(); delete f.canonical.meta.queries.x402TokenSplit
  f.canonical.x402.daily = f.canonical.x402.daily.filter(r => r.day !== '2026-09-12')
  const ids = inspectFeeds(f, {}, now).issues.map(i => i.id)
  assert.ok(ids.includes('source.x402TokenSplit')); assert.ok(ids.includes('gap.x402Daily'))
})
test('bad values do not replace last good comparison baseline', () => {
  const f = feeds(); f.canonical.x402.totalTxs = 0
  const result = inspectFeeds(f, { 'x402.totalTxs': 100000000 }, now)
  assert.ok(result.issues.some(i => i.id === 'drop.x402.totalTxs'))
  assert.equal(result.observations['x402.totalTxs'], 100000000)
})
test('normal is quiet, critical alerts arrive immediately, no daily repeats', () => {
  const issues = [{ id: 'coverage.x402Chains', detail: 'stale' }]
  assert.equal(notificationPlan({}, [], now), null)
  assert.equal(notificationPlan({}, issues, now).kind, 'alert')
  const sent = { notifiedIds: ['coverage.x402Chains'], lastSentAt: new Date(now).toISOString() }
  assert.equal(notificationPlan(sent, issues, now + 23 * 3600000), null)
  assert.equal(notificationPlan(sent, issues, now + 24 * 3600000), null)
  assert.equal(notificationPlan(sent, [], now + 1000), null)
  assert.equal(notificationPlan({ notifiedIds: [] }, [], now + 2000), null)
})
test('different issue triggers notification without waiting for tomorrow', () => {
  const state = { notifiedIds: ['old'], lastSentAt: new Date(now).toISOString() }
  assert.equal(notificationPlan(state, [{ id: 'new', detail: 'failed' }], now).kind, 'alert')
})
test('missed job is detected even without failure event; old failure replaced by recovery', () => {
  const runs = WORKFLOWS.map((name, i) => ({ name, id: i + 2, head_branch: 'main', status: 'completed', conclusion: 'success', updated_at: new Date(now).toISOString() }))
  assert.deepEqual(inspectRuns(runs, now), [])
  assert.ok(inspectRuns(runs.slice(1), now).some(i => i.id === 'task.missing.Update Dune Data'))
  runs.push({ ...runs[0], id: 1, conclusion: 'failure' })
  assert.deepEqual(inspectRuns(runs, now), [])
})
test('independent daily heartbeat catches a missed check on the same morning', () => {
  const previous = { lastDailyAt: '2026-09-14T07:17:00Z' }
  assert.equal(monitorHealthy(previous, Date.parse('2026-09-15T07:00:00Z'), true), true)
  assert.equal(monitorHealthy(previous, Date.parse('2026-09-15T08:47:00Z'), true), false)
  assert.equal(monitorHealthy({ lastDailyAt: '2026-09-15T07:17:00Z' }, Date.parse('2026-09-15T08:47:00Z'), true), true)
})
test('callback watchdog supports existing state and detects missing, late and failed jobs', () => {
  const events = Object.fromEntries(WORKFLOWS.map((name, id) => [name, { id: id + 1, conclusion: 'success', at: new Date(now).toISOString() }]))
  assert.deepEqual(inspectEvents(events, now), [])
  assert.equal(inspectEvents({}, now).length, 4)
  events['Update Dune Data'].completedAt = new Date(now - 31 * 3600000).toISOString()
  assert.ok(inspectEvents(events, now).some(i => i.id === 'task.missing.Update Dune Data'))
  events['Update Dune Data'].completedAt = new Date(now).toISOString()
  events['Update Dune Data'].conclusion = 'failure'
  assert.ok(inspectEvents(events, now).some(i => i.id === 'task.failed.Update Dune Data'))
  events['Update Dune Data'].conclusion = 'success'
  assert.deepEqual(inspectEvents(events, now), [])
})

test('a persistent query hold alerts before freshness SLA expires and clears on recovery',()=>{
  const f=feeds();f.canonical.meta.queries.baseAgentic.refreshHold='previous execution cost exceeds cap'
  assert.ok(inspectFeeds(f,{},now).issues.some(i=>i.id==='hold.baseAgentic'))
  delete f.canonical.meta.queries.baseAgentic.refreshHold
  assert.ok(!inspectFeeds(f,{},now).issues.some(i=>i.id==='hold.baseAgentic'))
})

test('midnight callback allows scheduled daily update window; missing coverage alerts at 06 UTC',()=>{
  const f=healthyFeeds('2026-10-09T03:00:00Z'), midnight=Date.parse('2026-10-10T00:47:00Z')
  f.canonical.x402.chainsAsOf='2026-10-08T23:59:59.999Z'
  f.canonical.x402.daily=Array.from({length:8},(_,i)=>({day:new Date(Date.parse('2026-10-08')-i*864e5).toISOString().slice(0,10),txs:100}))
  const coverage = time => inspectFeeds(f,{},time).issues.filter(i=>i.id.startsWith('coverage.') || i.id==='gap.x402Daily')
  assert.deepEqual(coverage(midnight),[])
  assert.deepEqual(coverage(Date.parse('2026-10-10T05:59:59Z')),[])
  assert.ok(coverage(Date.parse('2026-10-10T06:00:00Z')).some(i=>i.id==='coverage.x402Chains'))
  assert.ok(coverage(Date.parse('2026-10-10T07:17:00Z')).some(i=>i.id==='gap.x402Daily'))
})

test('partial execution day cannot pass the next morning coverage check',()=>{
  const f=healthyFeeds('2026-09-23T02:21:44Z')
  f.canonical.x402.daily.push({day:'2026-09-23',txs:18316})
  f.canonical.updatedAt='2026-09-24T06:00:00Z'
  const ids=inspectFeeds(f,{},Date.parse('2026-09-24T07:17:00Z')).issues.map(i=>i.id)
  assert(ids.includes('coverage.x402Daily') && ids.includes('gap.x402Daily'))
  assert(!ids.includes('source.main') && !ids.includes('source.x402Daily'))
})
test('new extension fetch cannot hide an old, failed or mismatched window',()=>{
  const f=feeds(), ext=f.extensions
  ext.acpV2.asOf=ext.runs.acpV2.window.end=ext.runs.acpV2.window.start='2026-09-11'
  ext.acpV2.daily=[]
  ext.runs.erc8004Sources.ok=false
  const ids=()=>inspectFeeds(f,{},now).issues.map(i=>i.id)
  assert(ids().includes('coverage.acpV2') && ids().includes('window.erc8004Sources'))
  ext.runs.erc8004Sources.ok=true
  ext.runs.erc8004Sources.window.end='2026-09-13'
  assert(ids().includes('window.erc8004Sources'))
  delete f.extensions
  assert(ids().includes('fetch.extensions'))
})
test('sparse activity and rollback have different meanings',()=>{
  const f=feeds()
  f.extensions.acpV2.daily=[]
  assert.deepEqual(inspectFeeds(f,{},now).issues,[])
  const key='through.acpV2'
  const prior=inspectFeeds(f,{},now).observations
  f.extensions.acpV2.asOf=f.extensions.runs.acpV2.window.start=f.extensions.runs.acpV2.window.end='2026-09-13'
  const result=inspectFeeds(f,prior,now)
  assert(result.issues.some(i=>i.id==='coverage.acpV2'))
  assert.equal(result.observations[key],'2026-09-14')
  assert.deepEqual(inspectFeeds(feeds(),result.observations,now).issues,[])
})
test('web fallback, inner aggregate age and inference dates are independent',()=>{
  const f=feeds()
  f.web.virtuals.aggregates.asOf='2026-09-10T00:00:00Z'
  f.web.inferenceDemand.days=[{date:'2026-09-10'}]
  f.web.staleSections=['agentSupply']
  const ids=inspectFeeds(f,{},now).issues.map(i=>i.id)
  for(const key of ['web.virtualsAggregates','coverage.inferenceDemand','fallback.agentSupply'])assert(ids.includes(key))
})

test('migration ignores the old backlog, records partial resolution, and re-arms only that incident',()=>{
  const existing = {id:'registry.payaiSolana',detail:'old gap',signals:['first']}
  const stale = {id:'fallback.virtuals',detail:'old feed'}
  const added = {id:'task.failed.Update Dune Data',detail:'new failure'}
  const state = {notifiedIds:[existing.id,stale.id]}
  reconcileNotices(state,[existing,stale],now)
  assert.equal(notificationPlan(state,[existing,stale],now),null)
  reconcileNotices(state,[existing,added],now)
  const plan=notificationPlan(state,[existing,added],now)
  assert.match(plan.text,/new failure/)
  assert.doesNotMatch(plan.text,/old gap|old feed/)
  assert.deepEqual(state.recentResolutions.map(x=>x.id),[stale.id])
  assert.deepEqual(state.notifiedIds,[existing.id])
  assert.equal(notificationPlan(state,[existing,stale],now).kind,'alert')
  const expanded={...existing,signals:['first','second']}
  reconcileNotices(state,[expanded],now)
  assert.equal(notificationPlan(state,[expanded],now).kind,'alert')
})

test('weekly activity digest is limited to the Monday daily check and excludes other lingering incidents',()=>{
  const monday=Date.parse('2026-12-21T07:17:00Z')
  const active=[{id:'activity.facilitator.Polygon',detail:'activity'},{id:'registry.payaiSolana',detail:'old gap'}]
  const state={notifiedIds:active.map(i=>i.id)}
  assert.equal(notificationPlan(state,active,monday),null)
  assert.equal(notificationPlan(state,active,monday-86400000,{daily:true}),null)
  const plan=notificationPlan(state,active,monday,{daily:true})
  assert.equal(plan.kind,'weekly')
  assert.match(plan.text,/activity/)
  assert.doesNotMatch(plan.text,/old gap/)
  state.lastActivityDigest=plan.digest
  assert.equal(notificationPlan(state,active,monday+60000,{daily:true}),null)
  assert.equal(notificationPlan(state,active,monday+7*86400000,{daily:true}).kind,'weekly')
})

test('an unavailable feed cannot clear old notices or create a recovery loop',()=>{
  const previous=[{id:'registry.payaiSolana',detail:'known'},{id:'fallback.virtuals',detail:'web'}]
  const issues=[{id:'fetch.canonical'},{id:'fetch.web'}]
  retainUnobserved(previous,issues)
  const state={notifiedIds:previous.map(i=>i.id)}
  reconcileNotices(state,issues,now)
  assert.equal(state.recentResolutions,undefined)
  assert.equal(state.notifiedIds.length,2)
})

test('a stale ACP registration is identified even with a fresh launch, no historical Smithery alarm',()=>{
  const f=feeds()
  const old='2026-09-10T00:00:00Z'
  f.web.agentSupply.smitheryAsOf=old
  f.web.virtuals.acpAsOf=old
  f.web.virtuals.launchedAsOf=new Date(now).toISOString()
  f.web.virtuals.staleParts=['registrations']
  f.web.staleSections=['virtuals']
  const {issues}=inspectFeeds(f,{},now)
  assert.deepEqual(issues.map(i=>i.id).sort(),['fallback.virtuals','web.virtualsRegistrations'])
  assert(issues.every(i=>i.detail.includes('ACP 注册量')))
  const state={notifiedIds:['fallback.virtuals']}
  reconcileNotices(state,issues,now)
  assert.equal(notificationPlan(state,issues,now),null)
  const first = notificationPlan({},issues,now)
  assert.match(first.text,/54 小时/)
  assert.equal(first.ids.length,1)
})

test('one ACP notice through fallback, 54h, 72h and partial recovery, then re-arm',()=>{
  const state={}
  const fallback={id:'fallback.virtuals',signals:['registrations','aggregates'],detail:'ACP fallback'}
  const registrations={id:'web.virtualsRegistrations',detail:'54 hours'}
  const aggregates={id:'web.virtualsAggregates',detail:'72 hours'}
  function check(issues) {
    reconcileNotices(state,issues,now)
    const plan=notificationPlan(state,issues,now)
    if(plan) Object.assign(state,{notifiedIds:plan.ids,notifiedSignals:plan.signals})
    return plan
  }
  const first=check([fallback])
  assert.match(first.text,/ACP 注册量、ACP 平台汇总/)
  assert.equal(first.ids.length,1)
  assert.equal(check([fallback,registrations]),null)
  assert.equal(check([fallback,registrations,aggregates]),null)
  assert.equal(check([aggregates]),null)
  assert.equal(state.recentResolutions,undefined)
  assert.equal(check([]),null)
  assert.equal(state.recentResolutions.length,1)
  const again=check([aggregates,registrations,fallback])
  assert.equal(again.ids.length,1)
  assert.equal(again.text.match(/•/g).length,1)
  assert.match(again.text,/54 hours/)
  assert.match(again.text,/72 hours/)
})

test('Dec 19 accepted notices migrate silently and only the independent launch API escalates',()=>{
  const state={
    notifiedIds:['fallback.virtuals','web.virtualsRegistrations','fallback.x402Services','activity.facilitator.Celo'],
    notifiedSignals:{'fallback.virtuals':['registrations','aggregates']}
  }
  const issues=[
    {id:'fallback.virtuals',signals:['registrations','aggregates'],detail:'ACP'},
    {id:'web.virtualsRegistrations',detail:'54h'}, {id:'web.virtualsAggregates',detail:'72h'},
    {id:'fallback.x402Services',detail:'Bazaar'}, {id:'web.x402Services',detail:'stale'},
    {id:'activity.facilitator.Celo',detail:'low'}
  ]
  const raw=structuredClone(issues)
  reconcileNotices(state,issues,now)
  assert.equal(notificationPlan(state,issues,now),null)
  assert.deepEqual(issues,raw)
  assert.equal(state.recentResolutions,undefined)
  assert.equal(state.notifiedIds.length,3)
  issues[0].signals.push('launches')
  reconcileNotices(state,issues,now)
  const plan=notificationPlan(state,issues,now)
  assert.match(plan.text,/上线量/)
  assert.doesNotMatch(plan.text,/ACP|54h|72h|Bazaar|low/)
  assert.equal(state.notifiedIds.length,3) // not yet accepted
  const blocked=[{id:'fetch.web',detail:'web unavailable'},issues.at(-1)]
  retainUnobserved(raw,blocked)
  reconcileNotices(state,blocked,now)
  assert.equal(state.recentResolutions,undefined)
  assert.match(notificationPlan(state,blocked,now).text,/web unavailable/)
})

test('a same-source timeout remains visible but unrelated alerts are delivered both ways',()=>{
  for (const [first,second] of [['fallback.agentSupply','web.agentSupply'],['web.agentSupply','fallback.agentSupply']]) {
    const state={notifiedIds:[first]}
    const remaining=[{id:second,detail:'same MCP source'}]
    reconcileNotices(state,remaining,now)
    assert.equal(notificationPlan(state,remaining,now),null)
    const plan=notificationPlan(state,[...remaining,{id:'task.failed.Update Dune Data',detail:'Dune failure'}],now)
    assert.match(plan.text,/Dune failure/)
    assert.doesNotMatch(plan.text,/MCP/)
  }
})

test('one transient launch failure is diagnostic only, never silences fresh ACP incidents or invalid data',()=>{
  const f=feeds()
  const v=f.web.virtuals
  f.web.staleSections=['virtuals']
  Object.assign(v,{launchedAsOf:new Date(now).toISOString(),launchedAgents:60493,
    launchFailedScans:1,launchProblem:'unavailable',staleParts:['launches']})
  const plan=()=>notificationPlan({},inspectFeeds(f,{},now).issues,now)
  assert.equal(plan(),null)
  v.staleParts.push('registrations')
  assert.deepEqual(plan().ids,['incident.virtualsAcp'])
  assert.doesNotMatch(plan().text,/上线量/)
  v.staleParts.pop()
  v.launchProblem='invalid'
  assert.deepEqual(plan().ids,['web.virtuals'])
  v.launchProblem='unavailable'
  v.launchedAgents=0
  assert.deepEqual(plan().ids,['web.virtuals'])
  v.launchedAgents=60493
  v.launchedAsOf=new Date(now-55*3600000).toISOString()
  assert.match(plan().text,/54 小时/)
})

test('one catalog fluctuation is quiet, two scans notify once, a successful scan re-arms',()=>{
  const f=feeds(),s={},w=f.web
  const inspect=()=>{
    const {issues}=inspectFeeds(f,{},now)
    reconcileNotices(s,issues,now)
    const p=notificationPlan(s,issues,now)
    if(p)s.notifiedIds=p.ids
    return p
  }
  w.x402CatalogCheck={checkedAt:w.updatedAt,failedScans:1,problem:'total-drift',runId:'1234'}
  w.staleSections=['x402Services']
  assert.ok(inspectFeeds(f,{},now).issues.find(i=>i.deferCatalog))
  for(let i=0;i<4;i++)assert.equal(inspect(),null)
  w.x402CatalogCheck.failedScans=2
  const first=inspect()
  assert.match(first.text,/服务目录.*连续 2 次.*域名.*runs\/1234/)
  assert.doesNotMatch(first.text,/链上日表/)
  assert.deepEqual(first.ids,['web.x402Services'])
  assert.equal(inspect(),null)
  w.x402Services.asOf=new Date(now-25*3600000).toISOString()
  assert.equal(inspect(),null)
  w.x402Services.asOf=w.updatedAt
  w.staleSections=[];w.x402CatalogCheck={checkedAt:w.updatedAt,failedScans:0}
  assert.equal(inspect(),null)
  assert.equal(s.recentResolutions.at(-1).id,'web.x402Services')
  w.staleSections=['x402Services']
  w.x402CatalogCheck={checkedAt:w.updatedAt,failedScans:2,problem:'unstable-page'}
  assert.deepEqual(inspect().ids,['web.x402Services'])
})
test('a proved shift gets one quiet scan, not a free pass for a missing snapshot or a critical change',()=>{
  const f=feeds(),s={},w=f.web
  const proof={offset:31040,before:1,after:-1,guard:32}
  w.staleSections=['x402Services']
  const c=w.x402CatalogCheck={checkedAt:w.updatedAt,failedScans:1,problem:'page-shift',runId:'7001',shift:proof}
  const plan=()=>{
    const {issues}=inspectFeeds(f,{},now)
    reconcileNotices(s,issues,now)
    const p=notificationPlan(s,issues,now)
    if(p){s.notifiedIds=p.ids;s.notifiedSignals=p.signals}
    return p
  }
  assert.equal(plan(),null)
  assert.equal(plan(),null)
  c.runId='7002'
  c.failedScans=2
  assert.match(plan().text,/错位.*连续 2 次.*7002/)
  assert.equal(plan(),null)
  c.problem='identity-change'
  assert.match(plan().text,/关键字段/)
  assert.equal(plan(),null)
  c.problem='repeated-url'
  assert.equal(plan(),null) // no additional symptom while the official count remains absent
  assert.equal(plan(),null)
  c.failedScans=1;c.problem='page-shift'
  assert.equal(plan(),null)
  assert.deepEqual(s.notifiedIds,['web.x402Services'])
  w.staleSections=[];w.x402CatalogCheck={checkedAt:w.updatedAt,failedScans:0}
  assert.equal(plan(),null)
  assert.deepEqual(s.notifiedIds,[])
  w.staleSections=['x402Services'];w.x402CatalogCheck=c
  w.x402Services.asOf=new Date(now-24*3600000).toISOString()
  assert.deepEqual(plan().ids,['web.x402Services'])
  assert.equal(plan(),null)
  delete w.x402Services
  assert.deepEqual(plan().ids,['web.catalogIntegrity'])
})

test('a pre-upgrade catalog delay cannot suppress the first critical alert',()=>{
  const f=feeds(), w=f.web
  w.staleSections=['x402Services']
  w.x402CatalogCheck={checkedAt:w.updatedAt,failedScans:3,problem:'identity-change'}
  const s={notifiedIds:['web.x402Services']}
  const {issues}=inspectFeeds(f,{},now)
  reconcileNotices(s,issues,now)
  const p=notificationPlan(s,issues,now)
  assert.match(p.text,/关键字段/)
  s.notifiedSignals=p.signals
  reconcileNotices(s,issues,now)
  assert.equal(notificationPlan(s,issues,now),null)
})

test('no deferral without proof, on invalid terms or URLs, or on concurrent transaction gaps',()=>{
  const f=feeds(),w=f.web
  w.staleSections=['x402Services']
  const proof={offset:31040,before:1,after:0,guard:32}
  const c=w.x402CatalogCheck={checkedAt:w.updatedAt,failedScans:1,problem:'page-shift'}
  const plan=()=>notificationPlan({},inspectFeeds(f,{},now).issues,now)
  for(const shift of [null,{}, {...proof,guard:31},{...proof,before:0},{...proof,before:9},
      {...proof,after:1.5},{...proof,offset:31041}]){
    c.shift=shift
    assert.deepEqual(plan().ids,['web.x402Services'])
  }
  c.shift=proof
  for(const problem of ['url-change','identity-change','invalid-format','unverified','unexpected']){
    c.problem=problem
    assert.deepEqual(plan().ids,['web.x402Services'])
  }
  c.problem='page-shift'
  f.canonical.x402.daily.splice(-3,1)
  assert.ok(plan().ids.includes('gap.x402Daily'))
  assert.doesNotMatch(plan().text,/服务目录/)
  w.x402Services.walk.sha256='bad'
  assert.ok(plan().ids.includes('web.catalogIntegrity'))
})

test('a transient scan never excuses a damaged independent census in the feed or on the public site',()=>{
  const f=feeds(), w=f.web
  w.staleSections=['x402Services']
  w.x402CatalogCheck={checkedAt:w.updatedAt,failedScans:1,problem:'unstable-page'}
  Object.assign(w.x402Services.walk,{limit:970,pages:6,alternate:990,guard:32,tailRechecked:true,emptyNext:true})
  const plan=()=>notificationPlan({},inspectFeeds(f,{},now).issues,now)
  assert.equal(plan(),null)
  f.webPublished=structuredClone(w)
  f.webPublished.x402CatalogCheck.reported={total:0,asOf:w.updatedAt}
  assert.deepEqual(plan().ids,['publish.catalog'])
  delete f.webPublished.x402CatalogCheck.reported
  delete f.webPublished.x402Services.walk.tailRechecked
  assert.deepEqual(plan().ids,['publish.catalog'])
  delete f.webPublished
  delete w.x402Services.walk.emptyNext
  assert.deepEqual(plan().ids,['web.catalogIntegrity'])
  w.x402Services.walk.emptyNext=true
  Object.assign(w.x402Services,{totalListings:4999,returnedListings:4999,unreturnedListings:1})
  w.x402Services.walk.distinctUrls=4999
  assert.deepEqual(plan().ids,['web.catalogIntegrity'])
  w.x402Services.walk.confirmation={total:5000,returned:4999,limit:990,pages:6,sha256:w.x402Services.walk.sha256}
  assert.equal(plan(),null)
})

test('a stale website cannot manufacture a new failed scan; hard failures and 24 hours are never deferred',()=>{
  const f=feeds()
  f.webPublished=structuredClone(f.web)
  f.webPublished.staleSections=['x402Services']
  const plan=()=>notificationPlan({},inspectFeeds(f,{},now).issues,now)
  assert.equal(plan(),null)
  f.web.staleSections=['x402Services']
  f.web.x402CatalogCheck={checkedAt:f.web.updatedAt,failedScans:1,problem:'unstable-page'}
  const cat=f.web.x402Services
  cat.asOf=new Date(now-24*3600000).toISOString()
  assert.deepEqual(plan().ids,['web.x402Services'])
  cat.asOf=f.web.updatedAt
  f.canonical.x402.daily.splice(-3,1)
  assert(plan().ids.includes('gap.x402Daily'))
  assert.doesNotMatch(plan().text,/服务目录/)
  f.web.x402CatalogCheck.problem='unverified'
  assert(plan().ids.includes('web.x402Services'))
  f.web.x402CatalogCheck.problem='total-drift'
  cat.walk.sha256='bad'
  assert(plan().ids.includes('web.catalogIntegrity'))
  delete f.web.x402Services
  assert(plan().ids.includes('web.catalogIntegrity'))
  f.webPublished.updatedAt=new Date(now-25*3600000).toISOString()
  assert(plan().ids.includes('publish.webSnapshot'))
  f.webPublished=null
  assert(plan().ids.includes('fetch.webPublished'))
})
test('expected historical totals stay separate from a real ACP outage or malformed aggregate',()=>{
  const f=feeds(),v=f.web.virtuals
  const plan=()=>notificationPlan({},inspectFeeds(f,{},now).issues,now)
  const old='2026-09-01T00:00:00Z'
  Object.assign(v,{aggregateStatus:'historical',aggregateProblem:'missing-fields',acpAsOf:v.asOf,
    acpRegisteredAgents:100,staleParts:['aggregates'],aggregates:{asOf:old,totalJobs:200,successfulJobs:190,agentsScanned:99,grossAgenticUsd:2000}})
  assert.equal(plan(),null)
  f.web.staleSections=['virtuals'];v.staleParts.push('registrations')
  assert.match(plan().text,/注册量/)
  assert.doesNotMatch(plan().text,/汇总/)
  v.aggregateProblem='unverified'
  assert.match(plan().text,/汇总/)
  v.aggregates.successfulJobs=201
  assert(plan().ids.includes('web.virtualsIntegrity'))
})
test('new, missing or changed ERC-8004 differences alert even when the producer claims review',()=>{
  const f=feeds(),s=f.extensions.erc8004Sources,h=s.reconcile.history
  const ids=()=>inspectFeeds(f,{},now).issues.map(i=>i.id)
  assert.deepEqual(ids(),[])
  h.matchedDays=0
  h.mismatches=[{day:h.from,published:5,sources:10,reviewed:true}]
  assert(ids().includes('coverage.erc8004History'))
  h.mismatches=[];h.missing=[{day:h.from}]
  assert(ids().includes('coverage.erc8004History'))
  s.reconcile=null
  assert(ids().includes('coverage.erc8004History'))
})
test('a fresh file cannot conceal missing Tempo scope, a stale chain head or a partial merge',()=>{
  const ids=f=>inspectFeeds(f,{},now).issues.map(i=>i.id)
  const legacy=feeds()
  delete legacy.tempo.coverage.emitters
  assert.ok(ids(legacy).includes('coverage.tempo'))
  const stale=feeds()
  stale.tempo={...healthyFeeds('2026-09-10T12:00:00Z').tempo,updatedAt:stale.tempo.updatedAt}
  assert.ok(ids(stale).includes('source.tempoHead'))
  const mismatch=feeds()
  mismatch.canonical.tempoMpp=structuredClone(mismatch.canonical.tempoMpp)
  mismatch.canonical.tempoMpp.coverage.headBlock='39000000'
  assert.ok(ids(mismatch).includes('publish.tempo'))
  const corrupt=feeds()
  corrupt.tempo=structuredClone(corrupt.tempo)
  corrupt.tempo.daily[0].events++
  assert.ok(ids(corrupt).includes('publish.tempo'))
  const unavailable=[{id:'fetch.tempo'}]
  retainUnobserved([{id:'coverage.tempo'}],unavailable)
  assert.ok(unavailable.some(i=>i.id==='coverage.tempo'))
})

test('a valid tail mismatch explains the incident without weakening an immediate warning',()=>{
  const f=feeds(), w=f.web
  w.staleSections=['x402Services']
  const tail={limit:970,offset:60140,total:60647,expected:507,received:573}
  w.x402CatalogCheck={checkedAt:w.updatedAt,failedScans:1,problem:'unverified',tail}
  const current=()=>inspectFeeds(f,{},now).issues.find(i=>i.id==='fallback.x402Services')
  assert.match(current().detail,/Coinbase.*60647.*507.*573.*66.*上次/)
  assert.ok(!current().deferCatalog)
  assert.deepEqual(current().signals,['delay','unverified'])
  tail.received='573'
  assert.doesNotMatch(current().detail,/60647/)
  tail.received=573
  w.x402CatalogCheck.problem='identity-change'
  assert.match(current().detail,/条款/)
  assert.ok(!current().deferCatalog)
})

test('a declared total can explain drift but never renew the verified clock or hide a real incident',()=>{
  const f=feeds(), w=f.web, state={}
  const tail={limit:970,offset:60140,total:60647,expected:507,received:575,matched:573}
  w.staleSections=['x402Services']
  const reported={total:60647,asOf:w.updatedAt}
  const check=w.x402CatalogCheck={checkedAt:w.updatedAt,failedScans:1,problem:'tail-shift',tail,reported}
  const mail=()=>{
    const issues=inspectFeeds(f,{},now).issues
    reconcileNotices(state,issues,now)
    const p=notificationPlan(state,issues,now)
    if(p){state.notifiedIds=p.ids;state.notifiedSignals=p.signals}
    return p
  }
  assert.equal(mail(),null)
  check.failedScans=2
  assert.equal(mail(),null) // the declaration is current even after two shifted walks
  assert.equal(mail(),null)
  check.problem='identity-change'
  assert.match(mail().text,/关键字段/)
  assert.equal(mail(),null)
  check.problem='tail-shift'
  check.failedScans=1
  const deferred=()=>inspectFeeds(f,{},now).issues.find(i=>i.deferCatalog)
  assert.ok(deferred())
  tail.matched=0
  assert(!deferred())
  tail.matched=573
  w.x402Services.asOf=new Date(now-24*3600000).toISOString()
  assert.ok(deferred())
  reported.total=-1
  assert.deepEqual(mail().ids,['web.catalogIntegrity'])
})

test('same-walk two-listing difference stays internal, regardless of earlier totals or repeat callbacks',()=>{
  const f=feeds(), w=f.web
  w.staleSections=['x402Services']
  const c=w.x402CatalogCheck={checkedAt:w.updatedAt,failedScans:2,problem:'reference-drift',
    reported:{total:61143,asOf:w.updatedAt},tail:{offset:61110,limit:970,total:61143,expected:33,received:37,matched:36},
    reference:{distinct:61145,returned:61146,repeatAt:6790}}
  const inspect=()=>inspectFeeds(f,{},now).issues
  const mail=()=>notificationPlan({},inspect(),now)
  assert.match(inspect().find(i=>i.deferCatalog).detail,/61143.*61145/)
  assert.equal(mail(),null)
  c.failedScans=3
  assert.equal(mail(),null)
  for(const [object,key,value] of [[c.reference,'repeatAt',6791],[c.reference,'distinct',61146],
    [c.tail,'received',52],[c.reported,'total',61144],[c,'reference',undefined],
    [c,'problem','identity-change'],[c,'reported',undefined]]){
    const old=object[key]
    object[key]=value
    assert.deepEqual(mail()?.ids,['web.x402Services'],key)
    object[key]=old
  }
  for(const delta of [3,6,7]){
    c.tail.received=c.tail.matched=33+delta+1
    c.reference.distinct=61143+delta
    c.reference.returned=c.reference.distinct+1
    assert.equal(Boolean(mail()),delta>6)
  }
  c.tail.received=c.tail.matched=36
  c.reference.distinct=61145
  c.reference.returned=61146
  w.x402Services.asOf=new Date(now-24*3600000).toISOString()
  assert.equal(mail(),null)
})

test('official total survives duplicate URLs, an older domain scan only enters the weekly maintenance digest',()=>{
  const monday=Date.parse('2026-12-28T07:17:00Z')
  const iso=new Date(monday).toISOString()
  const f=healthyFeeds(iso),w=f.web
  w.staleSections=['x402Services']
  const c=w.x402CatalogCheck={checkedAt:iso,runId:'52426005122',failedScans:1,
    problem:'repeated-url',reported:{total:62730,asOf:iso}}
  const state={notifiedIds:['web.x402Services'],notifiedSignals:{'web.x402Services':['delay','repeated-url']}}
  function current(){
    return inspectFeeds(f,{},monday).issues.filter(i=>i.id.includes('x402Services'))
  }
  for(const hours of [1,24,71,72,100]){
    w.x402Services.asOf=new Date(monday-hours*3600000).toISOString()
    c.failedScans++
    const issues=current()
    assert.equal(issues[0]?.referenceOnly,true)
    reconcileNotices(state,issues,monday)
    assert.deepEqual(state.notifiedIds,[])
    assert.equal(notificationPlan(state,issues,monday),null)
    assert.equal(notificationPlan(state,issues,monday+86400000,{daily:true}),null)
    const weekly=notificationPlan(state,issues,monday,{daily:true})
    if(hours<72)assert.equal(weekly,null)
    else {
      assert.equal(weekly.kind,'weekly')
      assert.match(weekly.text,/维护摘要.*72/)
      assert.deepEqual(weekly.ids,[])
      assert.equal(notificationPlan({lastActivityDigest:weekly.digest},issues,monday,{daily:true}),null)
    }
  }
  const mixed=notificationPlan({},[...current(),{id:'gap.x402Daily',detail:'daily data missing'}],monday)
  assert.deepEqual(mixed.ids,['gap.x402Daily'])
  assert.doesNotMatch(mixed.text,/重复网址/)
  c.problem='url-change'
  assert.equal(notificationPlan({},current(),monday),null)
  for(const problem of ['invalid-format','identity-change']){
    c.problem=problem
    assert.equal(notificationPlan({},current(),monday)?.kind,'alert')
  }
})

test('missing official totals have their own clock and counter, not the age or failure count of domain scans',()=>{
  const f=feeds(), w=f.web
  const previous={bazaarReport:{asOf:w.updatedAt,total:5000}}
  w.x402Services.asOf=new Date(now-90*3600000).toISOString()
  w.staleSections=['x402Services']
  const c=w.x402CatalogCheck={checkedAt:w.updatedAt,failedScans:7,problem:'unavailable',missingReports:1}
  const mail=()=>notificationPlan({},inspectFeeds(f,previous,now).issues,now)
  assert.equal(mail(),null)
  c.missingReports=2
  assert.match(mail().text,/连续 2 次未取得官方总数/)
  c.missingReports=1
  previous.bazaarReport.asOf=new Date(now-24*3600000).toISOString()
  assert.equal(mail().kind,'alert')
  c.missingReports=99
  assert.deepEqual(mail().ids,['web.catalogIntegrity'])
})

test('a 20% drop compares only dated declarations, survives duplicate callbacks and clears on recovery',()=>{
  const f=feeds(),w=f.web
  const first=inspectFeeds(f,{},now).observations
  assert.equal(first.bazaarReport.total,5000)
  w.staleSections=['x402Services']
  const c=w.x402CatalogCheck={checkedAt:new Date(now).toISOString(),failedScans:3,problem:'repeated-url',
    reported:{total:4001,asOf:new Date(now).toISOString()}}
  assert.equal(notificationPlan({},inspectFeeds(f,first,now).issues,now),null)
  c.reported.total=4000
  const a=inspectFeeds(f,first,now)
  const plan=notificationPlan({},a.issues,now)
  assert.deepEqual(plan.ids,['web.catalogDrop'])
  assert.equal(a.observations.bazaarReport.total,5000)
  const state={notifiedIds:plan.ids}
  const again=inspectFeeds(f,a.observations,now)
  reconcileNotices(state,again.issues,now)
  assert.equal(notificationPlan(state,again.issues,now),null)
  c.reported.total=5001
  reconcileNotices(state,inspectFeeds(f,a.observations,now).issues,now)
  assert.deepEqual(state.notifiedIds,[])
})
