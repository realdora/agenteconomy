import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {repair} from './elysium.mjs'
import {requireReviewedHistory} from '../../../scripts/dune/registry-history.mjs'

// Manual audit test, needs the original commit locally. No live services.
const snapshot=file=>JSON.parse(execFileSync('git',['show','64e594fc96bc726591268b6864ad848572e346d5:'+file],
  {cwd:import.meta.dirname,maxBuffer:16000000}))
const input=snapshot('public/coverage-extensions.json')
const base=snapshot('scripts/dune/baselines.json').erc8004Registry
const registry=snapshot('public/data.json').erc8004Registry
const proof=JSON.parse(readFileSync(new URL('elysium.json',import.meta.url)))
const fixed=repair(input,base,registry,proof)
const a=input.erc8004Sources,b=fixed.erc8004Sources

test('exactly 620 recovered in the source breakdown, repeated repair is identical',()=>{
  assert.deepEqual(repair(fixed,base,registry,proof),fixed)
  assert.deepEqual(b.daily.flatMap((r,i)=>r.total===a.daily[i].total?[]:[[r.day,r.total,r.total-a.daily[i].total]]),
    [['2026-11-28',1649,208],['2026-11-29',1578,213],['2026-11-30',1605,199]])
  assert.deepEqual({...fixed,erc8004Sources:a},input)
  assert.deepEqual(b.recentRows.filter(r=>r.chain!=='elysium'||!proof.rows.some(t=>t.day===r.day)),a.recentRows)
  assert.deepEqual({...b,reconcile:a.reconcile,recentRows:a.recentRows,daily:a.daily},a)
  assert.equal(b.reconcile.history.matchedDays,255)
  assert.equal(b.reconcile.history.mismatches.length,4)
  assert.equal(b.reconcile.historicalDifferences.sourceElysium.length,0)
})
test('old exclusions are not accepted after recovery, partial or modified input fails closed',()=>{
  assert.throws(()=>requireReviewedHistory(a.reconcile.history,b.daily),/regression/)
  requireReviewedHistory(b.reconcile.history,a.daily)
  const bad=structuredClone(input)
  bad.erc8004Sources.recentRows.push(proof.rows[0])
  assert.throws(()=>repair(bad,base,registry,proof))
  const corrupt=structuredClone(proof)
  corrupt.rows[0].source='unverified'
  assert.throws(()=>repair(input,base,registry,corrupt))
  const missing=structuredClone(input)
  missing.erc8004Sources.recentRows=missing.erc8004Sources.recentRows.filter(r=>r.day!=='2026-11-30')
  assert.throws(()=>repair(missing,base,registry,proof))
})
