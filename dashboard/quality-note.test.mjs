import test from 'node:test'
import assert from 'node:assert/strict'
import {metricNote,registryNote} from './quality-note.mjs'
const row={id:'virtuals',source:'Virtuals API',asOf:'2026-12-20T21:13:29.312Z',publication:'previous snapshot'}
const web={virtuals:{directoryRetryAt:'2026-12-22T00:00:00Z'}}
test('last observation date survives, launch and paused directory are independent',()=>{
  const launch=metricNote(row,web)
  assert.equal(launch.label,'Delayed')
  assert.equal(launch.date,'2026-12-20')
  for(const id of ['virtualsAggregates','virtualsRegistrations'])
    assert.equal(metricNote({...row,id},web).label,'Paused')
  for(const id of ['virtuals','acpV2'])
    assert.equal(metricNote({...row,id,publication:'snapshot'},web),undefined)
  assert.equal(metricNote({...row,publication:'historical',freshness:'review'},web),undefined)
})
test('unverified figures, rejected changes, incomplete listings and delays have distinct explanations',()=>{
  assert.equal(metricNote(row,{virtuals:{launchProblem:'invalid'}}).label,'Under review')
  assert.equal(metricNote({...row,publication:'withheld'},web).date,undefined)
  const catalog={...row,id:'x402Services',publication:'snapshot'}
  assert.equal(metricNote(catalog,{x402Services:{unreturnedListings:1}}).label,'Partial')
  assert.equal(metricNote(catalog,{x402Services:{unreturnedListings:0}}),undefined)
  assert.equal(metricNote({...catalog,freshness:'review'},web).label,'Delayed')
})
test('historical differences do not discredit current weeks, unverified comparisons take priority',()=>{
  const registryHistory={mismatches:[{}],comparedDays:259,through:'2026-12-20'}
  assert.equal(registryNote({registryHistory}).label,'History note')
  assert.equal(registryNote({registryHistory,registryChangeBlocked:true}).label,'Under review')
  assert.equal(registryNote({registryHistory:{mismatches:[]}}),undefined)
})
