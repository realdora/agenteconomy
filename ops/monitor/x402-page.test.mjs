import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectX402Page } from './coverage.mjs'
import { notificationPlan, reconcileNotices } from './core.mjs'
import { dailyPageHtml } from './fixtures/healthy-feeds.mjs'

const day = '2026-12-30'
const executedAt = '2026-12-31T03:20:09.955Z'
const now = Date.parse(executedAt) + 2*3600000
const data = {meta:{queries:{x402Daily:{executedAt}}},x402:{daily:[
  {day:'2026-12-31',txs:555}, {day,txs:134665}, {day:'2026-12-29',txs:54321},
]}}
const page = dailyPageHtml(day,'134,665')
const inspect = (source,at=now)=>inspectX402Page(data,{source},at)
const signal = source=>inspect(source)[0]?.signals?.[0]

test('Stats accepts both editorial versions, different words and count/date order',()=>{
  for (const source of [
    page, dailyPageHtml(day,134665,'transactions'),
    page.replace('recorded 134,665 payment records on 2026-12-30','on 2026-12-30 counted 134,665 transfers'),
    page.replace('stat-lead','big stat-lead compact').replace('134,665 payment','<b>134,665</b> payment'),
  ]) assert.deepEqual(inspect(source),[])
})

test('card, summary and UTC date are checked separately, including partial-day mixups',()=>{
  for (const [source,field] of [
    [page.replace('>134,665<','>134,664<'),'主数字'],
    [page.replace('<small>'+day,'<small>2026-12-29'),'主数字'],
    [page.replace('134,665 payment','134,666 payment'),'摘要'],
    [page.replace('on '+day,'on 2026-12-29'),'摘要'],
    [dailyPageHtml('2026-12-31',555),'主数字'],
    [dailyPageHtml(day,'986,523'),'主数字'],
  ]) {
    const [issue] = inspect(source)
    assert.equal(issue.id,'page.x402')
    assert.deepEqual(issue.signals,['mismatch'])
    assert.ok(issue.detail.includes(field) && issue.detail.includes('134665') && issue.detail.includes('/stats/x402-daily-transactions'))
  }
})

test('never use an unrelated URL, a hidden copy, ambiguous markup or invalid numbers as proof',()=>{
  const card = page.match(/<div class="stat-lead">.*?<\/small><\/div>/)[0]
  for(const source of [
    '', 'new layout', '<p>recorded 134,665 transactions on 2026-12-30, the latest complete UTC day</p>',
    page.replace('x402-daily-transactions','x402-transactions'),
    page.replace('stat-lead','stat-lead-label'), page.replace('stat-answer','old-answer'),
    page.replace(card,card+card), page.replace('<small>','<small hidden>'),
    ...['script','template','style','noscript'].map(t=>page.replace(card,'<'+t+'>'+card+'</'+t+'>')),
    page.replace(card,'<!--'+card+'-->'),
    page.replace('>134,665<','>13,4665<'), page.replace('134,665 payment','13,4665 payment'),
    page.replace('>134,665<','>134665.0<'), page.replace('<small>'+day,'<small>2026-11-31'),
    page.replace('>134,665<','>9007199254740992<'),
  ]) assert.equal(signal(source),'unreadable',source.slice(0,240))
  assert.deepEqual(inspectX402Page(data,{error:'HTTP 503'},now)[0].signals,['unreadable'])
})

test('two-hour grace ends exactly on time and an explicit zero remains valid',()=>{
  assert.deepEqual(inspect('invalid',now-1),[])
  assert.equal(signal('invalid'),'unreadable')
  const empty = {...data,x402:{daily:[{day,txs:0}]}}
  assert.deepEqual(inspectX402Page(empty,{source:dailyPageHtml(day,0)},now),[])
})

test('a known page-read incident cannot swallow a real mismatch, even across rollout',()=>{
  const previous = {id:'page.x402',detail:'x402 页面完整日摘要无法识别；请检查展示或页面结构，不能默认为正常。'}
  const state = {issues:[previous],notifiedIds:[previous.id],notifiedSignals:{}}
  function check(issues) {
    reconcileNotices(state,issues,now)
    state.issues=issues
    const plan=notificationPlan(state,issues,now)
    if(plan) { state.notifiedIds=plan.ids; state.notifiedSignals=plan.signals }
    return plan
  }
  const bad = inspect(dailyPageHtml(day,134666))
  const migrated = structuredClone(state)
  reconcileNotices(migrated,bad,now)
  assert.equal(notificationPlan(migrated,bad,now).kind,'alert')
  assert.equal(check(inspect('layout gone')),null)
  assert.equal(check(bad).kind,'alert')
  assert.equal(check(bad),null)
  assert.equal(check(inspect(page)),null)
  assert.deepEqual(state.notifiedIds,[])
  assert.equal(state.recentResolutions.at(-1).id,previous.id)
  assert.equal(check(bad).kind,'alert')
})
