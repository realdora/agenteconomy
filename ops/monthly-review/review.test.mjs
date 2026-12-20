import test from 'node:test'
import assert from 'node:assert/strict'
import {target,receipt} from './plan.mjs'
import {message,send} from './notify.mjs'

const env={GITHUB_EVENT_NAME:'schedule',GITHUB_REPOSITORY:'realdora/agenteconomy',GITHUB_REF:'refs/heads/main'}
const trial={...env,GITHUB_EVENT_NAME:'push',GITHUB_ACTOR:'realdora',GITHUB_TRIGGERING_ACTOR:'realdora',GITHUB_REF:'refs/heads/feat/monthly-share-review-1219'}
const month='2026-11', commit='a'.repeat(40), now=new Date('2026-12-10T00:00:00Z')
const edition={month,revision:1,source:{commit},publishedAt:'2026-12-09T08:30:00Z'}
const catalog={reports:{[month]:{revisions:[edition]}}}
const pins={'2026-11:1':{sourceCommit:commit}}
const plan=target(catalog,{},env,now)
test('one trial, no backfill or new mail for approved editions',()=>{
  assert.equal(target(catalog,pins,trial,now).key,'monthly-share-preview-2026-11-r1')
  assert.ok(target(catalog,pins,env,now).reason)
  assert.equal(target(catalog,{},env,new Date('2027-01-05')).key,plan.key)
  assert.match(target(catalog,{},env,new Date('2027-01-09')).reason,/Waiting/)
  assert.throws(()=>target(catalog,{},env,new Date('2027-01-28')),/Missing/)
  assert.throws(()=>target(catalog,{}, {...trial,GITHUB_TRIGGERING_ACTOR:'other'},now))
  assert.throws(()=>target(catalog,{}, {...env,GITHUB_REF:trial.GITHUB_REF},now))
  const next=structuredClone(catalog)
  next.reports[month].revisions.push({...edition,revision:2})
  assert.equal(target(next,pins,env,now).key,'monthly-share-2026-11-r2')
})
test('receipt checks distinguish scope and stop on unknown delivery',async()=>{
  const mock=(suffix,branch='main')=>async url=>{
    const name=plan.key+'-'+suffix
    const artifacts=url.endsWith(name)?[{name,expired:false,workflow_run:{head_branch:branch,repository_id:1,head_repository_id:1}}]:[]
    return Response.json({artifacts,total_count:artifacts.length})
  }
  assert.equal(await receipt(plan,'fake',mock('sent')),'Already delivered')
  assert.equal(await receipt(plan,'fake',mock('sent','other')),null)
  await assert.rejects(receipt(plan,'fake',mock('claim')),/unresolved/)
  await assert.rejects(receipt(plan,'fake',async()=>new Response(null,{status:503})),/verify/)
})
test('only send verified PNGs to the fixed recipient with a stable key',async()=>{
  const draft={editorialReviewRequired:true,month,revision:1,sourceCommit:commit,insight:'A finding',post:'Sample',alternatives:[],to:'bad@example.org'}
  assert.throws(()=>message(plan,draft))
  assert.throws(()=>message(plan,{...draft,revision:2}))
  const mail=message(plan,draft,Buffer.from('89504e470d0a1a0a0000000d49484452000004b000000276','hex'))
  const delivery={ALERT_TO:'owner@example.org',ALERT_FROM:'from@example.org',RESEND_API_KEY:'fake'}
  await send(plan,mail,delivery,async(url,r)=>{
    assert.equal(url,'https://api.resend.com/emails')
    assert.equal(r.headers['Idempotency-Key'],plan.key)
    const body=JSON.parse(r.body)
    assert.deepEqual(body.to,[delivery.ALERT_TO])
    assert.equal(body.attachments.length,1)
    return Response.json({id:'stub'})
  })
  await assert.rejects(send(plan,mail,delivery,async()=>Response.json({})),/acceptance/)
  assert.equal(message(plan,{...draft,insight:null,post:null}).attachments,undefined)
})
