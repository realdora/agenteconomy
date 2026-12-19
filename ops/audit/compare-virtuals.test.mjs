import test from 'node:test'
import assert from 'node:assert/strict'
import { compareJobs } from './compare-virtuals.mjs'
import { addDays } from '../../scripts/coverage/lib.mjs'

const today = '2026-12-19'
function fixture() {
  const datapoints = Array.from({length:30},(_,i)=>({
    timestamp:addDays(today,i-29)+'T00:00:00.000Z',
    value:i===29 ? 9999 : 600+i
  }))
  const daily=datapoints.slice(1,-1).map(p=>({
    day:p.timestamp.slice(0,10),chain:'base',created:1,funded:1,submitted:1,completed:1,rejected:0
  }))
  const asOf=daily.at(-1).day
  const run={ok:true,executionId:'example',window:{start:daily[0].day,end:asOf}}
  return [{data:{datapoints}}, {acpV2:{asOf,daily,emptyDays:[]},runs:{acpV2:run}}]
}
test('checks daily changes across chains, excluding today and historical totals',()=>{
  const [api,ext]=fixture()
  const check=compareJobs(api,ext,today)
  assert.deepEqual(check.differences,[])
  assert.equal(check.days,28)
  assert.equal(check.reported,28)
  assert.equal(check.completed,28)
  ext.acpV2.daily.push({...ext.acpV2.daily[0],chain:'arc',completed:2})
  assert.deepEqual(compareJobs(api,ext,today).differences,[{day:'2026-11-21',reported:1,completed:3}])
})
test('no estimated jobs across a missing day, duplicate, malformed value or counter reset',()=>{
  for (const change of [
    p=>p.splice(3,1),p=>p.push(p[4]),p=>p[4].value=null,p=>p[5].value=0,
    p=>p[6].timestamp='2026-11-26T14:00:00.000Z'
  ]) {
    const [api,ext]=fixture()
    change(api.data.datapoints)
    assert.throws(()=>compareJobs(api,ext,today),/JOB|counter/)
  }
})
test('requires a confirmed coverage window and evidence for zero days',()=>{
  const [api,ext]=fixture()
  const {day}=ext.acpV2.daily.shift()
  assert.throws(()=>compareJobs(api,ext,today),/verified/)
  ext.acpV2.emptyDays.push({day,executionId:'example'})
  assert.deepEqual(compareJobs(api,ext,today).differences,[{day,reported:1,completed:0}])
  ext.runs.acpV2.ok=false
  assert.throws(()=>compareJobs(api,ext,today),/verified/)
})
