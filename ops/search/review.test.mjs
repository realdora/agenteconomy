import test from 'node:test'
import assert from 'node:assert/strict'
import {periods, milestone, sitemap, summary, inspectIndex, run} from './review.mjs'
const root='https://agenteconomy.to/'
const xml='<urlset><loc>https://agenteconomy.to</loc></urlset>'
test('only 7, 14 and 28 days after the December submission, not calendar rollover or 21',()=>{
  assert.deepEqual(['2026-12-27','2027-01-03','2027-01-10','2027-01-17','2027-01-24'].map(milestone),[7,14,null,28,null])
  for(const [now,end] of [['2026-12-27','2026-12-24'],['2027-01-03','2026-12-31'],['2027-01-17','2027-01-14']]){
    const {baseline:[a,b],current:[c,d]}=periods(now,end)
    assert.ok(b<'2026-12-20' && c==='2026-12-21' && d===end)
    assert.equal(Date.parse(b)-Date.parse(a),Date.parse(d)-Date.parse(c))
    assert.equal(new Date(a).getUTCDay(),new Date(c).getUTCDay())
  }
  assert.equal(periods('2026-12-20','2026-12-17').current,null)
  assert.throws(()=>periods('2026-12-20',undefined))
})
test('only canonical URLs, distinguish canonical conflicts from non-indexing',()=>{
  assert.deepEqual(sitemap(xml),[root])
  for(const u of [root,root+'?x',root+'#x','https://external.example/','https://someone@agenteconomy.to/'])
    assert.throws(()=>sitemap(xml+'<loc>'+u+'</loc>'))
  assert.equal(inspectIndex(root,{verdict:'PASS',googleCanonical:root+'a'}).indexed,false)
  assert.equal(inspectIndex(root,{verdict:'NEUTRAL'}).indexed,false)
  assert.throws(()=>inspectIndex(root,{}))
})
test('aggregate clicks divided by impressions and impression-weighted positions, empty is unknown',()=>{
  assert.equal(summary([]),null)
  assert.deepEqual(summary([{clicks:1,impressions:2,position:1},{clicks:0,impressions:8,position:6}]),
    {clicks:1,impressions:10,ctr:0.1,position:5})
})
test('main and restricted user only, no secrets in sitemap requests, no mail on manual or non-due days',async()=>{
  const env = {GITHUB_REF:'refs/heads/main',GITHUB_REPOSITORY:'realdora/agenteconomy',GITHUB_EVENT_NAME:'schedule',
    GSC_ACCESS_TOKEN:'mock-google',REVIEW_TO:'owner@example.org',REVIEW_FROM:'test@example.org',RESEND_KEY:'mock-mail'}
  let calls=0, sent=0, permissionLevel='siteRestrictedUser'
  const request = async (url, opts)=>{
    calls++
    if (url===root+'sitemap.xml') {assert.equal(opts.headers,undefined);return new Response(xml)}
    if (url==='https://api.resend.com/emails') {
      sent++
      assert.equal(opts.headers.authorization,'Bearer mock-mail')
      assert.equal(opts.headers['Idempotency-Key'],'agent-search-2026-12-20-day-7')
      assert.deepEqual(JSON.parse(opts.body).to,[env.REVIEW_TO])
      assert.ok(!opts.body.includes('mock-google'))
      return Response.json({id:'simulated'})
    }
    assert.equal(opts.headers.authorization,'Bearer mock-google')
    if (!opts.body) return Response.json({permissionLevel})
    if (url.endsWith('index:inspect')) return Response.json({inspectionResult:{indexStatusResult:{verdict:'PASS'}}})
    assert.ok(url.endsWith('/searchAnalytics/query'))
    const body=JSON.parse(opts.body)
    assert.equal(body.dataState,'final')
    return Response.json({rows:[{keys:[body.dimensions[0]==='date'?'2026-12-24':root],clicks:1,impressions:12,position:4}]})
  }
  const sunday = new Date('2026-12-27T16:37Z')
  await run(env,new Date('2027-01-10T16:37Z'),request)
  await assert.rejects(run({...env,GITHUB_REF:'refs/heads/topic'},sunday,request))
  assert.equal(calls,0)
  await run({...env,GITHUB_EVENT_NAME:'workflow_dispatch'},sunday,request)
  assert.equal(sent,0)
  await run(env,sunday,request)
  permissionLevel='siteFullUser'
  await assert.rejects(run(env,sunday,request),/Restricted/)
  assert.equal(sent,1)
})
