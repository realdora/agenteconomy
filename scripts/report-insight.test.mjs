import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { monthlyInsight, shortlist } from '../lib/report-insight.ts'

const load = name => JSON.parse(readFileSync(new URL('../' + name, import.meta.url), 'utf8'))
const { reports } = load('lib/report-snapshot-fallback.json')
const spotlight = load('content/report-spotlights.json')['2026-11:1']
const edition = month => structuredClone(reports[month].revisions[0])
const nov = edition('2026-11')

test('November compares two series separately and keeps adoption out of both totals', () => {
  const { statement, tx, reg } = monthlyInsight(nov)
  assert.equal(statement, 'x402 transactions more than doubled while new ERC-8004 registrations fell.')
  assert.deepEqual([tx.value, tx.momPct, reg.value, reg.momPct], [13423639, 163.8, 651542, -41.4])
  assert.equal(spotlight.sourceCommit, nov.source.commit)
  assert.deepEqual([spotlight.date, spotlight.value, spotlight.scope], ['2026-11-19', '175+', '45 markets'])
  assert.equal(new URL(spotlight.url).hostname, 'investor.visa.com')
})

test('the frozen timeline includes two changes of coverage without a comparable x402 trend', () => {
  const months = ['06','07','08','09','10','11']
  assert.deepEqual(months.map(m => Boolean(monthlyInsight(edition('2026-'+m)))),
    [true, true, true, false, false, true])
  assert.equal(monthlyInsight(edition('2026-06')).statement, 'Both x402 transactions and new ERC-8004 registrations fell.')
})

test('skip misleading comparisons, incomplete observations and duplicate dates', () => {
  for (const change of [
    m => { m.momPct = null }, m => { m.momPct = 42 },
    m => { m.comparison.value = 0 }, m => { m.comparison.month = '2026-09' },
    m => { m.comparison.comparisonKey = 'other' }, m => { m.grain = 'week' },
    m => { m.rows.pop() }, m => { m.rows[0].date = m.rows[1].date },
    m => { m.rows[1].value++ }, m => { m.end = '2026-11-30' },
  ]) {
    const report = edition('2026-11')
    change(report.metrics.find(m => m.id === 'ercRegistrations'))
    assert.equal(monthlyInsight(report), null, String(change))
  }
})

test('select a different dimension, keep disclosure dates, and rank orders ahead of adoption and traffic', () => {
  const issuer = { ...spotlight, id: 'visa', type: 'Adoption', period: 'November 2026',
    fact: 'Issuers participating in a program', limit: 'No transaction count' }
  const rejected = [
    { type: 'Pilot' }, { value: '' }, { url: '' }, { limit: '' },
    { date: '2026-12-01' }, { period: 'October 2026' }, { fact: 'x402 payments' },
    { company: 'ERC-8004' },
  ].map(change => ({...issuer, ...change}))
  assert.deepEqual(shortlist(nov, rejected), [])
  const valid = [issuer, {...issuer, id: 'traffic', type: 'Traffic', value: '800M'},
    {...issuer, id: 'orders', type: 'Orders', value: '24'}]
  assert.deepEqual(shortlist(nov, valid).map(d => d.id), ['orders','visa','traffic'])
  assert.deepEqual(shortlist(edition('2026-10'), valid), [])
})

import { prepareDraft } from './draft-share.mjs'
test('email draft reconciles both frozen revisions and never forces a third metric', () => {
  const draft = prepareDraft({reports}, [], '2026-11')
  assert.equal(draft.card.feature.metrics.length, 2)
  assert.equal(draft.candidate, null)
  assert.ok(!draft.post.includes('Visa'))
  const changed = structuredClone(reports)
  changed['2026-10'].revisions[0].metrics[0].value++
  assert.equal(prepareDraft({reports:changed}, [], '2026-11').insight, null)
  assert.equal(prepareDraft({reports}, [], '2026-10').card, null)
})

test('prioritize a measurable event and retain context and caveats for the editor', () => {
  const base = {company:'Demo', date:'2026-11-18', period:'November 2026', type:'Orders', value:'456',
    url:'https://example.org/nov', fact:'456 online orders', title:'Demo reported 456 orders',
    label:'Orders', limit:'A limited pilot'}
  const draft=prepareDraft({reports}, [{...base,type:'Traffic',id:'traffic'},{...base,id:'orders'}], '2026-11')
  assert.equal(draft.candidate.id,'orders')
  assert.equal(draft.candidate.limit,base.limit)
  assert.equal(draft.card.feature.metrics.at(-1).value,'456')
  assert.match(draft.post,/456 orders/)
  assert.equal(draft.editorialReviewRequired,true)
  const long=prepareDraft({reports}, [{...base,id:'orders',label:'A label too long for the third column'}], '2026-11')
  assert.equal(long.included,false)
  assert.equal(long.card.feature.metrics.length,2)
})
