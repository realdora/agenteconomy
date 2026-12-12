import { test } from 'node:test'
import assert from 'node:assert/strict'
import { healthyFeeds } from './fixtures/healthy-feeds.mjs'
import { inspectFeeds, inspectRuns, inspectEvents, notificationPlan, monitorHealthy, WORKFLOWS } from './core.mjs'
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
test('normal is quiet, first alert immediate, persistent reminder after 24h, recovery once', () => {
  const issues = [{ id: 'coverage.x402Chains', detail: 'stale' }]
  assert.equal(notificationPlan({}, [], now), null)
  assert.equal(notificationPlan({}, issues, now).kind, 'alert')
  const sent = { notifiedIds: ['coverage.x402Chains'], lastSentAt: new Date(now).toISOString() }
  assert.equal(notificationPlan(sent, issues, now + 23 * 3600000), null)
  assert.equal(notificationPlan(sent, issues, now + 24 * 3600000).kind, 'reminder')
  assert.equal(notificationPlan(sent, [], now + 1000).kind, 'recovery')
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
