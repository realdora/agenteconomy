import test from 'node:test'
import assert from 'node:assert/strict'
import { chooseWindow, mergeByDay, parseAcpRows, parseSourceRows, rollupSources, summarizeSources, reconcileWithRegistry, checkSourceChains } from './lib.mjs'

test('window: normal run rescans the last three complete days', () => {
  assert.deepEqual(chooseWindow({ today: '2026-11-11', lastStoredDay: '2026-11-10' }), { start: '2026-11-08', end: '2026-11-10' })
  assert.deepEqual(chooseWindow({ today: '2026-11-11' }), { start: '2026-11-08', end: '2026-11-10' })
})

test('window: stretches after an outage but never past maxDays', () => {
  assert.equal(chooseWindow({ today: '2026-11-11', lastStoredDay: '2026-11-05' }).start, '2026-11-06')
  assert.equal(chooseWindow({ today: '2026-11-11', lastStoredDay: '2026-09-01' }).start, '2026-11-01')
})

test('window: override is explicit and validated', () => {
  assert.equal(chooseWindow({ today: '2026-11-11', override: '2026-10-01' }).start, '2026-10-01')
  assert.throws(() => chooseWindow({ today: '2026-11-11', override: '2026-11-11' }))
  assert.throws(() => chooseWindow({ today: '2026-11-11', override: 'yesterday' }))
})

test('merge: window days are replaced, older days kept, empty days dropped', () => {
  const stored = [{ day: '2026-11-07', v: 1 }, { day: '2026-11-08', v: 2 }, { day: '2026-11-09', v: 3 }]
  const fresh = [{ day: '2026-11-08', v: 20 }, { day: '2026-11-10', v: 40 }, { day: '2026-11-11', v: 99 }]
  assert.deepEqual(mergeByDay(stored, fresh, { start: '2026-11-08', end: '2026-11-10' }),
    [{ day: '2026-11-07', v: 1 }, { day: '2026-11-08', v: 20 }, { day: '2026-11-10', v: 40 }])
})

test('parse: ACP rows, and bad counts are rejected', () => {
  const row = { period: '2026-11-10 00:00:00.000 UTC', blockchain: 'base', jobs_created: 31, jobs_funded: 31, jobs_submitted: 31, jobs_completed: 30, jobs_rejected: 0, unique_clients: 4, unique_providers: 5 }
  assert.deepEqual(parseAcpRows([row])[0], { day: '2026-11-10', chain: 'base', created: 31, funded: 31, submitted: 31, completed: 30, rejected: 0, clients: 4, providers: 5 })
  assert.throws(() => parseAcpRows([{ ...row, jobs_created: 'n/a' }]))
})

const REG = '0x8004a169fb4a3325136eb29fa0ceb6d2e539a432'
const src = (day, chain, source, registered, contract = REG) => ({ period: `${day} 00:00:00.000 UTC`, blockchain: chain, contract_address: contract, source, registered, unique_owners: registered })

test('sources: rollup, summary and testnet filter', () => {
  const rows = parseSourceRows([
    src('2026-11-09', 'arc', 'bulk.example', 900),
    src('2026-11-09', 'base', 'bulk.example', 50),
    src('2026-11-09', 'base', 'small.example', 40),
    src('2026-11-09', 'bnb', '(long tail)', 10, '0xABC'),
    src('2026-11-09', 'sepolia', 'bulk.example', 5000),
    src('2026-11-10', 'base', 'small.example', 100),
  ], new Set(['sepolia']))
  const rollup = rollupSources(rows, { registry: REG })
  assert.deepEqual(rollup[0], { day: '2026-11-09', total: 1000, canonicalRegistry: 990, exLargestSource: 50,
    topSources: [{ source: 'bulk.example', registered: 950 }, { source: 'small.example', registered: 40 }] })
  const s = summarizeSources(rollup, 7)
  assert.equal(s.total, 1100)
  assert.equal(s.largestSource, 'bulk.example')
  assert.equal(s.largestShare, 0.864)
  assert.equal(s.exLargest, 150)
  assert.equal(summarizeSources([], 7), null)
})

test('reconcile: complete days must match; the last published day is skipped as partial', () => {
  const rollup = [{ day: '2026-11-07', total: 6730 }, { day: '2026-11-08', total: 6248 }, { day: '2026-11-09', total: 7039 }]
  const published = [{ day: '2026-11-07', agents: 6730 }, { day: '2026-11-08', agents: 6248 }, { day: '2026-11-09', agents: 1282 }]
  assert.deepEqual(reconcileWithRegistry(rollup, published), { compared: 2, mismatches: [] })
  published[1].agents = 6000
  assert.equal(reconcileWithRegistry(rollup, published).mismatches.length, 1)
})

test('ERC-8004 source groups require a valid day, chain, contract, host bucket and count',()=>{
  const row=src('2026-12-10','base','example.com',3)
  for(const bad of [{blockchain:null},{contract_address:undefined},{source:''},
    {registered:0,unique_owners:0},{period:'2026-02-31'}])
    assert.throws(()=>parseSourceRows([{...row,...bad}]),/Invalid/)
})

test('source chain gate rejects compensated losses and distinguishes incomplete days from zero',()=>{
  const day='2026-12-10', window={start:day,end:day}
  const scan=parseSourceRows([src(day,'base','one',3),src(day,'base','two',2),src(day,'elysium','three',1)])
  const controls=[{day,chain:'base',registered:5},{day,chain:'elysium',registered:1}]
  const registry={daily:[{day,agents:6}],recentByChain:controls,asOf:'2026-12-11T00:15:00Z'}
  const shifted=parseSourceRows([src(day,'base','one',6)])
  assert.throws(()=>checkSourceChains([],shifted,registry,window),/disagree/)
  assert.throws(()=>checkSourceChains([],scan,{...registry,recentByChain:controls.slice(0,1)},window),/Incomplete/)
  assert.throws(()=>checkSourceChains([],scan,{...registry,recentByChain:[...controls,controls[0]]},window),/Invalid/)
  assert.deepEqual(checkSourceChains([],scan,registry,window),{verified:[day],pending:[]})
  for(const recentByChain of [undefined, []])
    assert.throws(()=>checkSourceChains([],shifted,{...registry,recentByChainFrom:day,recentByChain},window),/Missing ERC-8004 chain control/)
  const partial={...registry,recentByChainFrom:day,asOf:day+'T19:00:00Z',recentByChain:controls.slice(0,1)}
  assert.throws(()=>checkSourceChains(scan,shifted,partial,window),/lost unconfirmed/)
  assert.throws(()=>checkSourceChains(scan,shifted,{},window),/lost unconfirmed/)
  assert.deepEqual(checkSourceChains([],scan,partial,window),{verified:[],pending:[day]})
})

test('normal overlap restores late real source rows once and never modifies a frozen day',()=>{
  const day='2026-12-10', window={start:day,end:day}
  const first=src(day,'base','a.example',5)
  const late=src(day,'elysium','b.example',1)
  const old=parseSourceRows([src('2026-12-09','base','old.example',10),first])
  const fresh=parseSourceRows([first,late])
  const registry={daily:[{day,agents:6}],asOf:'2026-12-11T12:00:00Z',recentByChain:fresh}
  assert.deepEqual(checkSourceChains(old,fresh,registry,window).verified,[day])
  const merged=mergeByDay(old,fresh,window)
  assert.deepEqual(mergeByDay(merged,fresh,window),merged)
  assert.deepEqual(merged,[old[0],...fresh])
  assert.equal(rollupSources(merged,{registry:REG}).at(-1).total,6)
})
test('a billed failure is kept for today only, never blocks an unbilled or next-day collection',async()=>{
  const {paidFailureToday}=await import('./lib.mjs')
  const previous={ok:false,credits:0.055,lastErrorCredits:5.451575278,lastErrorDay:'2026-12-20'}
  assert.equal(paidFailureToday(previous,'2026-12-20'),true)
  assert.equal(paidFailureToday(previous,'2026-12-21'),false)
  for(const cost of [undefined,null,0])assert.equal(paidFailureToday({...previous,lastErrorCredits:cost},'2026-12-20'),false)
})
