import test from 'node:test'
import assert from 'node:assert/strict'
import {collectBazaar} from './bazaar.mjs'
import {reportedCatalog,agedReference} from './catalog-health.mjs'

const H=3600000, epoch=Date.parse('2026-12-30T00:01:00Z')
const iso=h=>new Date(epoch+h*H).toISOString()
const row=i=>({resource:'https://p'+i%4+'.example/'+i})
const prior=()=>({x402Services:{asOf:iso(-2),uniqueProviders:4,totalListings:500,
  reportedTotal:500,returnedListings:500,unreturnedListings:0,duplicateListings:0,
  walk:{limit:1000,pages:1,total:500,distinctUrls:500,headRechecked:true,sha256:'f'.repeat(64)}}})
const requestFor=(counter,head=501,total=500)=>async(url,opts)=>{
  assert.ok(opts.signal)
  const {searchParams:p}=new URL(url)
  const offset=+p.get('offset'),limit=+p.get('limit')
  const official=limit===20
  counter.push([limit,offset])
  return Response.json({pagination:{limit,offset,total:official?head:total},
    items:Array.from({length:official?20:total},(_,i)=>row(i))})
}
async function run(web,h,extra={}){
  const built=await collectBazaar(web,{runId:String(10+h),clock:()=>epoch+h*H,
    wait:async()=>{},request:requestFor([]),...extra})
  return {...built,updatedAt:iso(h),staleSections:built.x402CatalogCheck.failedScans?['x402Services']:[]}
}
test('four six-hour declarations, one UTC daily scan and a first eligible run after a missed slot',async()=>{
  let w=prior()
  const traffic=[]
  for(const h of [0,6,12,18,30,36]){
    w=await run(w,h,{request:requestFor(traffic,501+h)})
    assert.deepEqual(reportedCatalog(w),{total:501+h,asOf:iso(h)})
    assert.equal(w.x402Services.reportedTotal,500)
    assert.equal(w.x402Services.asOf,h<24?iso(0):iso(30))
    assert.equal(w.x402CatalogCheck.scan.runId,h<24?'10':'40')
    assert.deepEqual(w.staleSections,[])
    assert.equal(agedReference(w),false)
  }
  assert.equal(traffic.filter(([l])=>l===20).length,6)
  assert.equal(traffic.filter(([l])=>l===1000).length,4) // two heads plus two rechecks
})

test('today’s legacy failure counts as the attempt. A later fresh total cannot rewrite it',async()=>{
  const old=prior()
  old.x402CatalogCheck={checkedAt:iso(0),runId:'89',reported:{total:499,asOf:iso(0)},failedScans:1,problem:'url-change'}
  old.staleSections=['x402Services']
  const requests=[]
  const result=await run(old,6,{request:requestFor(requests,511)})
  assert.deepEqual(requests,[[20,0]])
  assert.deepEqual(result.x402Services,old.x402Services)
  assert.equal(result.x402CatalogCheck.scan.runId,'89')
  assert.equal(result.x402CatalogCheck.failedScans,1)
  assert.equal(result.x402CatalogCheck.problem,'url-change')
  assert.equal(reportedCatalog(result).total,511)
  const next=await run(result,24)
  assert.equal(next.x402CatalogCheck.failedScans,0)
  assert.equal(next.x402CatalogCheck.problem,undefined)
})

test('hung scan is aborted. Its reference and timestamp survive, with no second daily attempt',async()=>{
  const old=prior()
  let aborted=false,times=0
  const stuck={scanBudgetMs:20,readDomains:({stop})=>{
    times++
    stop.addEventListener('abort',()=>{aborted=true})
    return new Promise(()=>{})
  }}
  const first=await run(old,0,stuck)
  assert.equal(aborted,true)
  assert.equal(first.x402CatalogCheck.problem,'unavailable')
  assert.equal(first.x402CatalogCheck.scan.difference,null)
  for(const h of [1,6,18]){
    const next=await run(first,h,stuck)
    assert.deepEqual(next.x402Services,old.x402Services)
    assert.deepEqual(reportedCatalog(next),{total:501,asOf:iso(h)})
    assert.equal(next.x402CatalogCheck.failedScans,1)
    assert.deepEqual(next.x402CatalogCheck.scan,first.x402CatalogCheck.scan)
  }
  assert.equal(times,1)
  const again=await run(first,24,stuck)
  assert.equal(again.x402CatalogCheck.failedScans,2)
  assert.equal(times,2)
})

test('missing official readings retain their real clock, not the concurrent walk or retry count',async()=>{
  const noHead={readTotal:async()=>{throw new TypeError('fetch failed')}}
  const first=await run(prior(),0,noHead)
  assert.equal(first.x402Services.asOf,iso(0))
  assert.deepEqual(reportedCatalog(first),{total:500,asOf:iso(-2)})
  assert.equal(first.x402CatalogCheck.missingReports,1)
  const repeat=await run(first,1,{...noHead,runId:'10'})
  assert.equal(repeat.x402CatalogCheck.missingReports,1)
  const second=await run(repeat,6,noHead)
  assert.equal(second.x402CatalogCheck.missingReports,2)
  const valid=await run(second,12)
  assert.equal(valid.x402CatalogCheck.missingReports,undefined)
  assert.equal(valid.x402CatalogCheck.failedScans,0)
  assert.equal(reportedCatalog(valid).asOf,iso(12))
  const none=await run({},0,noHead)
  assert.equal(none.x402Services.reportedTotal,500)
  assert.equal(reportedCatalog(none),undefined)
})

test('official read rejects impossible totals, malformed responses, HTTP 403 and older timestamps',async()=>{
  const web=await run(prior(),0)
  const head=(total,items=[row(1)])=>Response.json({pagination:{total,offset:0,limit:20},items})
  for(const request of [()=>head(-2),()=>head(200001),()=>head(1.1),()=>head('502'),
      ()=>head(500,[]),()=>head(500,[{}]),()=>new Response('not json'),()=>new Response('',{status:403})]){
    const v=await run(web,6,{request})
    assert.equal(v.x402CatalogCheck.reportProblem,'invalid-format')
    assert.deepEqual(reportedCatalog(v),reportedCatalog(web))
  }
  const v=await run(web,6,{readTotal:()=>({total:1100,asOf:iso(-4)})})
  assert.equal(v.x402CatalogCheck.reportProblem,'regression')
  assert.deepEqual(reportedCatalog(v),reportedCatalog(web))
  const limited=await run(web,6,{request:()=>new Response('',{status:429,headers:{'retry-after':'90'}})})
  assert.equal(limited.x402CatalogCheck.reportProblem,'unavailable')
  assert.equal(limited.x402CatalogCheck.declaration.requests,1)
})

test('two full URL sets record counts per side without leaking a URL, identity, raw error or terms',async()=>{
  for(const mode of ['same host','new host','terms']){
    const total=6200
    const w=await run(prior(),0,{request:async url=>{
      const p=new URL(url).searchParams,limit=+p.get('limit'),offset=+p.get('offset')
      const items=Array.from({length:Math.max(0,Math.min(limit,total-1-offset))},(_,j)=>row(offset+j))
      if(limit===1000 && offset===1000)items[1]=row(999)
      if(limit===990 && offset===990){
        items[0]=mode==='same host'?row(8998):{resource:'https://secret.example/abc'}
        if(mode==='terms')items[1].accepts=[{payTo:'sensitive'}]
      }
      return Response.json({pagination:{limit,offset,total},items})
    }})
    const c=w.x402CatalogCheck,s=c.scan
    assert.equal(c.problem,mode==='terms'?'identity-change':'url-change')
    if(mode!=='terms')assert.equal(s.failurePhase,'url-sets')
    assert.deepEqual(s.difference.only970,{urls:1,affectedDomains:1,exclusiveDomains:0})
    assert.deepEqual(s.difference.only990,{urls:1,affectedDomains:1,exclusiveDomains:mode==='same host'?0:1})
    for(const item of s.walks.slice(-2)){
      assert.deepEqual([item.reported,item.returned,item.distinctUrls],[6200,6199,6199])
      assert.ok(item.emptyNext && item.headRechecked && item.tailRechecked)
    }
    assert.ok(s.requests>12 && s.waitMs>=2500)
    assert.equal(w.x402Services.asOf,iso(-2))
    assert.equal(reportedCatalog(w).total,6200)
    assert.doesNotMatch(JSON.stringify(c),/https|example|sensitive|payTo|sha256/)
  }
})

test('a later scan failure does not clear a confirmed identity issue. Only verified details clear it',async()=>{
  const fail=problem=>({readDomains:async()=>{throw Object.assign(Error('sensitive'),{problem})}})
  const risk=await run(prior(),0,fail('identity-change'))
  const next=await run(risk,24,fail('url-change'))
  assert.deepEqual(next.x402CatalogCheck.risks,{'identity-change':{runId:'10'}})
  assert.doesNotMatch(JSON.stringify(next.x402CatalogCheck),/sensitive/)
  const both=await run(next,48,fail('invalid-format'))
  assert.deepEqual(both.x402CatalogCheck.risks,{'identity-change':{runId:'10'},'invalid-format':{runId:'58'}})
  assert.equal((await run(both,72)).x402CatalogCheck.risks,undefined)
})
