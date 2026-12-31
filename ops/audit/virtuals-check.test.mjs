import test from 'node:test'
import assert from 'node:assert/strict'
import {compareSnapshots} from './virtuals-check.mjs'
import {addDays} from '../../scripts/coverage/lib.mjs'

const today='2026-12-29'
function sample(){
  const daily=Array.from({length:28},(_,i)=>({day:addDays(today,i-28),increment:i===24?3:0}))
  const through=addDays(today,-1)
  const web={virtuals:{platformJobs:{daily,through}}}
  const ext={acpV2:{asOf:through,daily:daily.map(d=>({day:d.day,chain:'base',created:0,funded:0,
    submitted:0,completed:d.increment,rejected:0}))},runs:{acpV2:{executionId:'saved',ok:true,
    window:{start:addDays(today,-3),end:through}}}}
  return {web,ext,rows:daily}
}
test('compare both windows and detect revisions even if overall totals agree',()=>{
  const {web,ext,rows}=sample()
  const check=()=>compareSnapshots(web,ext,today).windows
  assert.deepEqual(check().map(w=>[w.status,w.days,w.peak.share]),[['matched',7,1],['matched',28,1]])
  rows[24].increment--
  rows[23].increment++
  assert.equal(check()[0].differences.length,2)
  assert.equal(check()[0].status,'divergent')
})
test('retain valid short window, distinguish gaps, lag, missing receipts and zero days',()=>{
  const {web,ext,rows}=sample()
  rows.shift()
  const check=()=>compareSnapshots(web,ext,today).windows
  assert.deepEqual(check().map(w=>w.status),['matched','incomplete'])
  assert.equal(check()[1].reported,undefined)
  assert.equal(compareSnapshots(web,ext,addDays(today,1)).windows[0].status,'lagging')
  ext.acpV2.daily[24].completed=rows[23].increment=0
  assert.equal(check()[0].peak,null)
  rows.push(rows[0])
  assert.throws(check,/duplicate/)
  rows.pop()
  ext.runs.acpV2.ok=false
  assert.throws(check,/Invalid/)
})
