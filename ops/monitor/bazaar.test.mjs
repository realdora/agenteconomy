import test from 'node:test'
import assert from 'node:assert/strict'
import {healthyFeeds} from './fixtures/healthy-feeds.mjs'
import {inspectBazaar,inspectFeeds,notificationPlan,reconcileNotices} from './core.mjs'
import {collectBazaar} from '../../scripts/quality/bazaar.mjs'

const H=3600000, now=Date.parse('2026-12-28T07:17:00Z')
const iso=h=>new Date(now+h*H).toISOString()
const make=(hours=10)=>{
  const w=healthyFeeds(iso(-hours)).web
  const checkedAt=iso(0)
  return {...w,updatedAt:checkedAt,staleSections:['x402Services'],x402CatalogCheck:{
    mode:'daily-v1',startedAt:checkedAt,checkedAt,runId:'1122',failedScans:1,problem:'url-change',
    reported:{total:59793,asOf:checkedAt},scan:{startedAt:checkedAt,checkedAt,runId:'1120'}
  }}
}
function replay(){
  const state={},history=[]
  const inspect=(w,h=0,daily=false)=>{
    const at=now+h*H
    const {issues,observations}=inspectBazaar(w,state,at)
    Object.assign(state,observations)
    reconcileNotices(state,issues,at)
    const p=notificationPlan(state,issues,at,{daily})
    if(p){
      history.push(p)
      state.notifiedIds=p.ids
      state.notifiedSignals=p.signals
      if(p.digest)state.lastActivityDigest=p.digest
    }
    return p
  }
  return {state,history,inspect}
}
test('Dec 30 callback: independent URL sets with the valid 59,793 declaration never page the operator',()=>{
  const w=make(6)
  const c=w.x402CatalogCheck
  delete c.mode
  c.runId='52686920387'
  w.x402Services.uniqueProviders=3730
  const issues=inspectBazaar(w,{},now).issues
  assert.ok(issues[0].referenceOnly)
  assert.match(issues[0].detail,/59793.*3730.*52686920387/)
  assert.doesNotMatch(issues[0].detail,/链上日表/)
  assert.equal(notificationPlan({},issues,now),null)
})
test('unpublished pagination symptoms can alternate indefinitely without urgent notices or closing identity risk',()=>{
  const w=make(78),c=w.x402CatalogCheck,{inspect,state}=replay()
  for(const name of ['url-change','unstable-page','reference-drift','total-drift','repeated-url',
      'page-shift','tail-shift','unavailable','unverified']){
    c.problem=name
    assert.equal(inspect(w),null)
  }
  assert.equal(inspect(w,0,true).kind,'weekly')
  assert.equal(inspect(w,0,true),null)
  c.problem='identity-change'
  c.risks={'identity-change':{runId:'1120'}}
  const first=inspect(w)
  assert.deepEqual(first.ids,['web.catalogIdentity'])
  assert.match(first.text,/收款.*1120/)
  c.problem='repeated-url'
  assert.equal(inspect(w),null)
  assert.deepEqual(state.notifiedIds,['web.catalogIdentity'])
  w.staleSections=[]
  c.failedScans=0
  delete c.risks
  delete c.problem
  w.x402Services.asOf=iso(0)
  assert.equal(inspect(w),null)
  assert.deepEqual(state.notifiedIds,[])
})
test('independent report and scan count failures separately. Neither callback retries nor scan skips count',async()=>{
  const {inspect,state}=replay()
  let w=make(80)
  assert.equal(inspect(w),null)
  for(const [h,id,expected] of [[6,13,1],[9,13,1],[12,14,2],[13,14,2]]){
    const v=await collectBazaar(w,{clock:()=>now+h*H,runId:String(id),
      readDomains:()=>{throw Error('must not run')},readTotal:()=>{throw new TypeError('fetch failed')}})
    w={...w,...v}
    assert.equal(w.x402CatalogCheck.missingReports,expected)
    assert.equal(w.x402CatalogCheck.failedScans,1)
    assert.equal(w.x402CatalogCheck.reported.asOf,iso(0))
    if(h===12)assert.match(inspect(w,h).text,/连续 2 次.*59793/)
    else assert.equal(inspect(w,h),null)
  }
  assert.deepEqual(state.notifiedIds,['web.x402Services'])
  const next=await collectBazaar(w,{clock:()=>now+14*H,runId:'15',readTotal:()=>({total:59000,asOf:iso(14)})})
  assert.equal(inspect({...w,...next},14),null)
  assert.deepEqual(state.notifiedIds,[])
  assert.equal(inspect({...w,...next},37.99),null)
  assert.match(inspect({...w,...next},38).text,/24 小时/)
})
test('an absent reference, damaged evidence, invalid official report and changed terms are independent alerts',()=>{
  for(const [edit,id] of [
    [w=>delete w.x402CatalogCheck.reported,'web.x402Services'],
    [w=>delete w.x402Services,'web.catalogIntegrity'],
    [w=>w.x402Services.walk.sha256='bad','web.catalogIntegrity'],
    [w=>w.x402CatalogCheck.reported.total=0,'web.catalogReportInvalid'],
    [w=>w.x402CatalogCheck.reported.asOf=iso(1),'web.catalogReportInvalid'],
    [w=>w.x402CatalogCheck.scan.startedAt=iso(1),'web.catalogIntegrity'],
    [w=>w.x402CatalogCheck.problem='invalid-format','web.catalogFormat'],
    [w=>w.x402CatalogCheck.problem='identity-change','web.catalogIdentity'],
    [w=>w.x402CatalogCheck.problem='new-unclassified','web.catalogIntegrity'],
    [w=>Object.assign(w.x402CatalogCheck,{missingReports:1,reportProblem:'regression'}),'web.catalogRegression'],
    [w=>Object.assign(w.x402CatalogCheck,{missingReports:1,reportProblem:'invalid-format'}),'web.catalogReportInvalid']
  ]){
    const {inspect}=replay(),w=make()
    edit(w)
    const first=inspect(w)
    assert.deepEqual(first?.ids,[id],id)
    assert.equal(inspect(w),null)
  }
})
test('a 20% decrease and identity change each open once. Recovery re-arms only the restored metric',()=>{
  const {inspect,state}=replay(),w=make(), c=w.x402CatalogCheck
  function change(h,total){
    c.startedAt=c.checkedAt=c.reported.asOf=iso(h)
    c.reported.total=total
    return inspect(w,h)
  }
  assert.equal(change(0,60000),null)
  assert.equal(change(1,48001),null)
  assert.equal(change(2,60000),null)
  c.problem='identity-change'
  assert.deepEqual(change(3,48000).ids,['web.catalogDrop','web.catalogIdentity'])
  assert.equal(inspect(w,3),null)
  assert.equal(state.bazaarReport.total,60000)
  assert.equal(change(4,60000),null)
  assert.deepEqual(state.notifiedIds,['web.catalogIdentity'])
  assert.match(change(5,48000).text,/降幅/)
  c.reported.total=60000
  c.startedAt=c.reported.asOf=iso(1)
  assert.match(inspect(w,5).text,/回退/)
})
test('a rewritten total, altered old domain scan or regressed scan clock alerts without replacing the baseline',()=>{
  for(const [edit,id] of [
    [w=>w.x402CatalogCheck.reported.total++,'web.catalogReportInvalid'],
    [w=>w.x402Services.uniqueProviders++,'web.catalogIntegrity'],
    [w=>w.x402Services.walk.sha256='9'.repeat(64),'web.catalogIntegrity'],
    [w=>w.x402Services.asOf=iso(-11),'web.catalogIntegrity']
  ]){
    const {inspect,state}=replay(),w=make()
    assert.equal(inspect(w),null)
    const good=structuredClone(w)
    edit(w)
    assert.deepEqual(inspect(w).ids,[id])
    assert.equal(inspect(w),null)
    assert.equal(state.bazaarReport.total,59793)
    assert.equal(state.bazaarReference.domains,100)
    assert.equal(state.bazaarReference.asOf,iso(-10))
    assert.equal(inspect(good),null)
    assert.deepEqual(state.notifiedIds,[])
  }
})
test('a stale reference cannot suppress a chain gap or send a bogus weekly digest during an official outage',()=>{
  const feed=healthyFeeds(iso(0))
  const w=make(75)
  feed.web.x402Services=w.x402Services
  feed.web.staleSections=w.staleSections
  feed.web.x402CatalogCheck=w.x402CatalogCheck
  feed.canonical.x402.daily.splice(-3,1)
  const mail=()=>notificationPlan({},inspectFeeds(feed,{},now).issues,now,{daily:true})
  const p=mail()
  assert.ok(p.ids.includes('gap.x402Daily'))
  assert.match(p.text,/维护摘要.*72/)
  Object.assign(w.x402CatalogCheck,{missingReports:2,reportProblem:'unavailable'})
  assert.doesNotMatch(mail().text,/维护摘要/)
})

test('Dec 30 upgrade carries an acknowledged scan risk once, without acknowledging a new outage',async()=>{
  for(const kind of ['identity-change','invalid-format']){
    const legacy=make(8),c=legacy.x402CatalogCheck
    delete c.mode
    delete c.scan
    c.runId='52763370434'
    c.reported.total=59710
    c.problem=kind
    const {issues}=inspectBazaar(legacy,{},now)
    const mail=notificationPlan({},issues,now)
    const accepted={notifiedIds:mail.ids,notifiedSignals:mail.signals,issues}
    assert.deepEqual(mail.ids,['web.x402Services'])
    const v=await collectBazaar(legacy,{runId:'52763370435',clock:()=>now+6*H,
      readTotal:()=>({total:59710,asOf:iso(6)}),readDomains:()=>{throw Error('same-day duplicate')}})
    const next={...legacy,...v}
    assert.equal(v.x402CatalogCheck.scan.runId,c.runId)
    const id=kind==='identity-change'?'web.catalogIdentity':'web.catalogFormat'
    function inspect(w,old){
      const current=inspectBazaar(w,{},now+6*H).issues
      const state=structuredClone(old)
      reconcileNotices(state,current,now+6*H)
      return {state,mail:notificationPlan(state,current,now+6*H)}
    }
    const transferred=inspect(next,accepted)
    assert.equal(transferred.mail,null)
    assert.deepEqual(transferred.state.notifiedIds,[id])
    const mismatch=structuredClone(next)
    mismatch.x402CatalogCheck.risks[kind].runId='52763370436'
    assert.deepEqual(inspect(mismatch,accepted).mail.ids,[id])
    const other=structuredClone(accepted)
    other.notifiedSignals['web.x402Services']=['delay','url-change']
    assert.deepEqual(inspect(next,other).mail.ids,[id])
    const outage=structuredClone(next)
    Object.assign(outage.x402CatalogCheck,{missingReports:2,reportProblem:'unavailable'})
    const alarm=inspect(outage,accepted).mail
    assert.match(alarm.text,/连续 2 次/)
    assert.doesNotMatch(alarm.text,/已拒绝这批明细/)
  }
})
