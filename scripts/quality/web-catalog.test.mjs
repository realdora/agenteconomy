import test from 'node:test'
import assert from 'node:assert/strict'
import {catalogCheck,collectCatalog,collectDownloads,retryDelay,urlDigest} from './web-catalog.mjs'

const now=Date.parse('2026-12-14T09:00:00Z')
const fixture=(request,delays=[])=>({request,clock:()=>now,wait:async ms=>delays.push(ms)})
const listings=Array.from({length:1103},(_,id)=>({resource:'https://h'+(id%5)+'.example/x',id}))
function pages(actual,reported,change=()=>{}) {
  return async url=>{
    const params=new URL(url).searchParams
    const limit=Number(params.get('limit')),offset=Number(params.get('offset'))
    const page={pagination:{limit,offset,total:reported},items:listings.slice(offset,Math.min(actual,offset+limit))}
    change(page,limit,offset)
    return Response.json(page)
  }
}
test('distinct listings can use the same URL. Short middle pages are retried without double counting',async()=>{
  let tries=0
  const p=await collectCatalog(fixture(pages(1103,1103,(page,_,offset)=>{
    if(!offset && tries++===0)page.items.pop()
  })))
  assert.deepEqual([tries,p.totalListings,p.uniqueProviders,p.unreturnedListings,p.top2ListingSharePct],[3,1103,5,0,40])
  for(const corrupt of [p=>p.items.pop(),p=>p.pagination.limit--,p=>p.items[0]={},p=>p.items[1]=p.items[0]])
    await assert.rejects(collectCatalog(fixture(pages(1103,1103,corrupt))),/Bazaar/)
})
test('one adjacent overlap must also match a page spanning the boundary',async()=>{
  const overlap=async (corrupt=-1,actual=1103)=>{
    const seen=[]
    const result=await collectCatalog(fixture(pages(actual,1103,(page,limit,offset)=>{
      if(offset<=1000 && offset+page.items.length>1000)page.items[1000-offset]=listings[999]
      if(limit===100 || limit===90 || (limit===1000 && !offset && seen.at(-1)===1200)){
        seen.push(offset)
        if(offset===corrupt)page.items[0]=listings[500]
      }
    })))
    assert.deepEqual(seen,[900,1000,990,1100,1200,0])
    return result
  }
  const x=await overlap()
  assert.deepEqual([x.totalListings,x.returnedListings,x.reportedTotal,x.unreturnedListings,x.duplicateListings,x.duplicateOffset],
    [1102,1103,1103,0,1,1000])
  for(const start of [900,1000,990,1100,0])await assert.rejects(overlap(start),/boundary/)
  await assert.rejects(overlap(-1,1102),/gap/)
  await assert.rejects(collectCatalog(fixture(pages(1103,1103,(page,_,offset)=>{
    if(offset===1000)page.items[0]=listings[998]
  }))),/repeated/)
})
test('new total restarts from zero once and a moving second revision fails closed',async()=>{
  for(const persistent of [false,true]){
    let starts=0
    const result=collectCatalog(fixture(pages(1103,1103,(page,_,offset)=>{
      if(!offset)starts++
      else if(starts===1 || persistent)page.pagination.total--
    })))
    if(persistent)await assert.rejects(result,/total changed/)
    else assert.equal((await result).totalListings,1103)
    assert.equal(starts,persistent?2:3)
  }
})
test('one unavailable terminal listing is disclosed only with a matching tail, empty next page and stable start',async()=>{
  const seen=[]
  const result=await collectCatalog(fixture(pages(1102,1103,(_,limit,offset)=>seen.push([limit,offset]))))
  assert.deepEqual(seen,[[1000,0],[1000,1000],[100,1100],[100,1200],[1000,0]])
  assert.deepEqual([result.totalListings,result.reportedTotal,result.unreturnedListings],[1102,1103,1])
  for(const position of [1100,1200]){
    await assert.rejects(collectCatalog(fixture(pages(1102,1103,(p,limit,offset)=>{
      if(limit===100 && offset===position)p.items[0]=listings[200]
    }))),/boundary/)
  }
  await assert.rejects(collectCatalog(fixture(pages(1101,1103))),/incomplete/)
})
test('echoed width, whole first page, stable distinct URL digest and ambiguous price changes',async()=>{
  const read=async mutate=>{
    const visits=[]
    const res=await collectCatalog(fixture(async url=>{
      const params=new URL(url).searchParams, offset=Number(params.get('offset'))
      visits.push([offset,Number(params.get('limit'))])
      const items=Array.from({length:Math.min(20,45-offset)},(_,i)=>({resource:'https://demo.example/'+(offset+i)}))
      mutate?.(items,offset,visits)
      return Response.json({pagination:{limit:20,total:45,offset},items})
    }))
    return {res,visits}
  }
  const {res,visits}=await read()
  assert.deepEqual(visits,[[0,1000],[20,20],[40,20],[0,20]])
  assert.equal(res.walk.distinctUrls,45)
  assert.equal(res.walk.pages,3)
  assert.match(res.walk.sha256,/^[a-f0-9]{64}$/)
  await assert.rejects(read((rows,n)=>{if(n===20)rows[0]={resource:'https://demo.example/1',price:2}}),/ambiguous/)
  await assert.rejects(read((rows,n,v)=>{if(!n && v.length%4===0)rows.at(-1).price=1}),/boundary/)
})
function downloads(url) {
  const pkg=decodeURIComponent(url.split('/').at(url.includes('npmjs')?-1:-2))
  if(url.includes('npmjs')){
    const days=Array.from({length:28},(_,i)=>({day:new Date(now-(29-i)*86400000).toISOString().slice(0,10),downloads:100}))
    return {package:pkg,downloads:days}
  }
  return {package:pkg,type:'recent_downloads',data:{last_month:3000}}
}
test('fixed nine-package estimate, daily cache, PyPI pacing and bounded retry after throttling',async()=>{
  let requests=0, python=0
  const delays=[]
  const opts=fixture(async url=>{
    requests++
    if(url.includes('pypi') && !python++)return new Response('',{status:429,headers:{'retry-after':'90'}})
    return Response.json(downloads(url))
  },delays)
  const snapshot=await collectDownloads(null,opts)
  assert.deepEqual([requests,python,snapshot.components.length,snapshot.totalWeeklyAvg4w],[10,4,9,6300])
  assert.deepEqual(delays.slice(-3),[90000,60000,60000])
  assert.equal(await collectDownloads(snapshot,opts),snapshot)
  assert.equal(requests,10)
  const broken=structuredClone(snapshot)
  broken.components[0]=broken.components[1]
  assert.deepEqual(await collectDownloads(broken,opts),snapshot)
  assert.equal(requests,19)
  assert.equal(retryDelay('Mon, 14 Dec 2026 09:00:03 GMT',now),3000)
  assert.equal(retryDelay('30',now),30000)
})
test('long cooldown, gaps in npm days and invalid PyPI counts reject the section for fallback',async()=>{
  for(const reason of ['cooldown','npm','PyPI']){
    await assert.rejects(collectDownloads(null,fixture(async url=>{
      const data=downloads(url)
      if(reason==='npm')data.downloads[10].day=data.downloads[9].day
      if(url.includes('pypi')){
        if(reason==='cooldown')return new Response('',{status:429,headers:{'Retry-After':'500'}})
        data.data.last_month=-1
      }
      return Response.json(data)
    })),new RegExp(reason))
  }
})
// Simulate different revisions in upstream offset caches.
const resource=i=>'https://h'+i%4+'.example/'+i
function mixedPages(change=()=>{},missing=3,{total=6200,shift=2910,delays=[]}={}) {
  const rows=Array.from({length:total-missing},(_,i)=>({resource:resource(i)}))
  return fixture(async url=>{
    const p=new URL(url).searchParams, limit=Number(p.get('limit')),offset=Number(p.get('offset'))
    let items=rows.slice(offset,offset+limit)
    if(limit===1000 && offset===1000)items[1]=rows[999]
    if(limit===970 && offset===shift)items=rows.slice(offset-8,offset-8+limit)
    const result={pagination:{limit,offset,total},items}
    change(result,limit,offset)
    return Response.json(result)
  },delays)
}
test('repair a shifted block only between matching anchors, independently verify a small gap',async()=>{
  const res=await collectCatalog(mixedPages())
  assert.deepEqual(res.walk.repairs,[2910])
  assert.equal(res.walk.confirmation.sha256,res.walk.sha256)
  assert.equal(res.walk.confirmation.limit,990)
  assert.deepEqual([res.totalListings,res.reportedTotal,res.unreturnedListings],[6197,6200,3])
  const full=await collectCatalog(mixedPages(undefined,0))
  assert.equal(full.totalListings,6200)
  assert.equal(full.walk.confirmation,undefined)
})
test('reject moving anchors, conflicting URL sets, changed totals, holes next to a shifted block and large gaps',async()=>{
  for(const mutate of [
    (p,l,o)=>{if(l===990 && o===990)p.items[949]={resource:'https://other.example/'}},
    (p,l,o)=>{if(l===990 && !o)p.items[0]={resource:'https://other.example/'}},
    (p,l,o)=>{if(l===970 && o===970)p.pagination.total--},
    (p,l,o)=>{if(l===970 && o===970)p.items.pop()},
    (p,l,o)=>{if(l===970 && o>=6200)p.items.push({resource:'https://other.example/'})}
  ]) await assert.rejects(collectCatalog(mixedPages(mutate)),/Bazaar/)
  await assert.rejects(collectCatalog(mixedPages(undefined,7)),/incomplete/)
})

test('53,806 listings: refill offset 52380 with two aligned reads, independently of a shift at 32010',async()=>{
  const total=53806, calls=[], delays=[]
  const result=await collectCatalog(mixedPages((page,limit,offset)=>{
    calls.push([limit,offset])
    assert.equal(offset%limit,0)
    if(limit===970 && offset===52380)page.items.splice(400,2)
  },0,{total,shift:32010,delays}))
  assert.equal(calls.filter(([l,o])=>l===970 && o===52380).length,3)
  assert.deepEqual(calls.filter(([l])=>l===980),[[980,51940],[980,52920]])
  assert.deepEqual(calls.slice(-3),[[970,0],[970,53350],[970,54320]])
  assert.deepEqual(result.walk.refilledPages,[{offset:52380,missing:2,limit:980}])
  assert.deepEqual(result.walk.repairs,[32010])
  assert.equal(result.walk.sha256,urlDigest(Array.from({length:total},(_,i)=>resource(i))))
  assert.deepEqual([result.totalListings,result.unreturnedListings,result.duplicateListings,result.uniqueProviders],
    [total,0,0,4])
  assert(!delays.includes(60000))
})

test('a head recheck tolerates only presentation fields, never revised terms or ambiguous listings',async()=>{
  const check=patch=>{
    let heads=0
    return collectCatalog(fixture(pages(1103,1103,(p,l,o)=>{
      if(!o && ++heads%2===0)p.items[2]={...p.items[2],...patch}
    })))
  }
  const clean=await check({})
  const edited=await check({title:'new title',description:'new copy',lastUpdated:'2026-12-26T14:00:00Z'})
  assert.equal(edited.walk.displayChanges,1)
  delete edited.walk.displayChanges
  assert.deepEqual(edited,clean)
  for(const field of [{id:2456},{method:'POST'},{price:20},{accepts:[{network:'base',payTo:'other'}]},
      {extensions:{bazaar:{info:{input:{method:'PUT'}}}}},{title:{amount:1}},{futureField:true}]){
    await assert.rejects(check(field),{problem:'identity-change'})
  }
  await assert.rejects(check({resource:'https://other.example/'}),{problem:'url-change'})
  await assert.rejects(collectCatalog(fixture(pages(1103,1103,(p,l,o)=>{
    if(o===1000)p.items[0]={...listings[999],lastUpdated:'new'}
  }))),/ambiguous/)
})

test('display-only changes in anchors, refill, head and tail keep the same verified URL count with no extra reads',async()=>{
  const count=[0,0]
  const run=i=>collectCatalog(mixedPages((p,l,o)=>{
    count[i]++
    if(l===970 && o===1940)p.items.splice(43,1)
    if(i)p.items=p.items.map(row=>({...row,description:'version '+count[i],lastUpdated:count[i]}))
  },0,{shift:null}))
  const clean=await run(0),edited=await run(1)
  assert.equal(count[1],count[0])
  assert.ok(edited.walk.displayChanges>=970+64+969+380)
  delete edited.walk.displayChanges
  assert.deepEqual(edited,clean)
  await assert.rejects(collectCatalog(mixedPages((p,l,o)=>{
    if(l===990 && o===3960)p.items[2].accepts=[{amount:'200'}]
  },3,{shift:null})),{problem:'identity-change'})
})

test('only two intact shifted anchors permit one bounded restart, never splice the failed scan',async()=>{
  for(const mode of ['persistent','recovers','large','one URL','changed terms']){
    const delays=[]
    const attempt=collectCatalog(mixedPages((p,l,o)=>{
      if(l!==990 || (mode==='recovers' && delays.includes(60000)))return
      if(mode==='one URL'){
        if(o===990)p.items[940]={resource:resource(9999)}
        return
      }
      p.items=p.items.map((r,i)=>({resource:resource(o+i-(mode==='large'?9:1))}))
      if(mode==='changed terms' && o===1980)p.items[44].price=2
    },0,{delays}))
    const [result]=await Promise.allSettled([attempt])
    const check=catalogCheck({},result,new Date(now).toISOString(),'915')
    const proof={offset:1940,before:1,after:1,guard:32}
    assert.equal(delays.filter(d=>d===60000).length,['persistent','recovers'].includes(mode)?1:0,mode)
    if(mode==='recovers'){
      assert.equal(check.failedScans,0)
      assert.deepEqual(result.value.walk.restartedAfterShift,proof)
      assert.equal(result.value.walk.sha256,urlDigest(Array.from({length:6200},(_,i)=>resource(i))))
    }else if(mode==='persistent'){
      assert.equal(check.problem,'page-shift')
      assert.deepEqual(check.shift,proof)
      assert.doesNotMatch(JSON.stringify(check),/https|example/)
    }else assert.equal(check.problem,mode==='changed terms'?'identity-change':'url-change')
  }
})

test('misleading pagination cannot hide invalid data, a large overrun or a persistent duplicate',async()=>{
  for(const fault of ['invalid','huge','duplicate']){
    const result=await Promise.allSettled([collectCatalog(mixedPages((p,l,o)=>{
      if(l!==970 || o!==5820)return
      if(fault==='invalid')p.items.push({})
      if(fault==='huge')for(let i=0;i<70;i++)p.items.push({resource:resource(6200+i)})
      if(fault==='duplicate')p.items[1]=p.items[2]
    },0,{shift:null}))])
    assert.equal(catalogCheck({},result[0],new Date(now).toISOString(),'111').problem,
      fault==='duplicate'?'repeated-url':fault==='invalid'?'invalid-format':'unverified')
  }
})

test('pagination noise cannot downgrade an unresolved duplicate within a scan or across a retry',async()=>{
  for(const mode of ['drift','length','retry']){
    const delays=[]
    const [result]=await Promise.allSettled([collectCatalog(mixedPages((page,limit,offset)=>{
      if(limit!==970 || offset!==970)return
      if(mode==='retry' && delays.includes(60000)){page.pagination.total++;return}
      page.items[3]=page.items[2]
      if(mode==='drift')page.pagination.total++
      if(mode==='length')page.items.pop()
    },0,{shift:null,delays}))])
    assert.equal(catalogCheck({},result,new Date(now).toISOString(),'915').problem,'repeated-url',mode)
    assert.equal(delays.filter(d=>d===60000).length,mode==='retry'?1:0)
  }
})

test('a refill cannot disguise changed neighbors, revised records, duplicate URLs or bad pagination',async()=>{
  for(const fault of ['left','right','partial','duplicate','total','overrun','adjacent']){
    const delays=[]
    const opts=mixedPages((page,limit,offset)=>{
      if(limit===970 && (offset===1940 || (fault==='adjacent' && offset===2910)))page.items.pop()
      if(limit!==940)return
      const at={left:1908,right:2941,partial:2480}[fault]
      if(at>=offset && at<offset+limit)page.items[at-offset]={...page.items[at-offset],price:2}
      if(offset!==2820)return
      if(fault==='duplicate')page.items[2909-offset]={resource:resource(42)}
      if(fault==='total')page.pagination.total++
      if(fault==='overrun')page.items.push({resource:resource(9999)})
    },0,{shift:null,delays})
    await assert.rejects(collectCatalog(opts),/Bazaar/,fault)
    assert.equal(delays.filter(d=>d===60000).length,['duplicate','overrun','total'].includes(fault)?1:0,fault)
  }
})

test('an empty interior page can be replaced, but a tail gap still needs the matching second census',async()=>{
  for(const conflict of [false,true]){
    const attempt=collectCatalog(mixedPages((p,l,o)=>{
      if(l===970 && o===1940)p.items=[]
      if(l===990 && o===1980)p.items.pop()
      if(conflict && l===990 && o===3960)p.items[1]={resource:resource(9999)}
    },3,{shift:null}))
    if(conflict)await assert.rejects(attempt,/independent URL sets differ/)
    else {
      const result=await attempt
      assert.deepEqual(result.walk.refilledPages,[{offset:1940,missing:970,limit:940}])
      assert.deepEqual(result.walk.confirmation.refilledPages,[{offset:1980,missing:1,limit:950}])
      assert.equal(result.walk.confirmation.sha256,result.walk.sha256)
      assert.equal(result.unreturnedListings,3)
    }
  }
})

test('a repeated resource with revised payment terms stops without retrying away the conflict',async()=>{
  const delays=[]
  await assert.rejects(collectCatalog(mixedPages((page,limit,offset)=>{
    if(!delays.includes(60000) && limit===970 && offset===1940)
      page.items[3]={resource:resource(100),price:3}
  },0,{shift:null,delays})),{problem:'identity-change'})
  assert.ok(!delays.includes(60000))
})

test('a residual duplicate or incomplete refill gets one delayed scan from zero, never a union',async()=>{
  for(const fault of ['repeat','short','persistent']){
    const delays=[], after=[]
    const attempt=collectCatalog(mixedPages((page,limit,offset)=>{
      if(delays.includes(60000)) {
        after.push([limit,offset])
        if(fault!=='persistent')return
      }
      if(limit===970 && offset===1940){
        if(fault==='short')page.items.pop()
        else page.items[3]={resource:resource(100)}
      }
      if(fault==='short' && limit===940 && offset===2820)page.items.pop()
    },0,{shift:null,delays}))
    if(fault==='persistent')await assert.rejects(attempt,/repeated resources/)
    else {
      const result=await attempt
      assert.equal(result.walk.delayedRetryMs,60000)
      assert.equal(result.walk.refilledPages,undefined)
      assert.equal(result.walk.sha256,urlDigest(Array.from({length:6200},(_,i)=>resource(i))))
    }
    assert.equal(delays.filter(d=>d===60000).length,1)
    assert.deepEqual(after[0],[970,0])
    assert.equal(after.filter(([l,o])=>l===970 && o===1940).length,1)
  }
})

test('a persistent tail overrun fails after a bounded check without silent truncation',async()=>{
  const delays=[]
  const result=collectCatalog(mixedPages((p,l,o)=>{
    if(l===970 && o===5820)for(let i=0;i<5;i++)p.items.push({resource:resource(6200+i)})
  },0,{shift:null,delays}))
  await assert.rejects(result,/expected 380, got 385/)
  assert.equal(delays.filter(d=>d===60000).length,1)
})

test('a concurrent upstream cooldown wins over a repairable hole, and the extra scan has a deadline',async()=>{
  for(const cooldown of [true,false]){
    let time=now
    const delays=[]
    const opts=mixedPages((p,l,o)=>{
      if(l===970 && o===970) {
        if(cooldown)p.items.pop()
        else p.items[7]={resource:resource(1)}
      }
    },0,{shift:null,delays})
    const request=opts.request
    opts.clock=()=>time
    opts.request=async url=>{
      if(cooldown && url.endsWith('limit=970&offset=1940'))
        return new Response('',{status:429,headers:{'retry-after':'120'}})
      if(delays.includes(60000))time+=90001
      return request(url)
    }
    await assert.rejects(collectCatalog(opts),cooldown?/cooldown/:/recovery time exhausted/)
    assert.equal(delays.includes(60000),!cooldown)
  }
})

test('one new census for drift in either independent width, including a one-short tail',async()=>{
  for(const width of [970,990]) {
    const delays=[],after=[],total=54943
    const result=await collectCatalog(mixedPages((p,l,o)=>{
      if(delays.includes(60000))after.push([l,o])
      else if(l===width && o===(width===970?54320:15840)){
        p.pagination.total--
        if(width===970)p.items.pop()
      }
    },width===990?1:0,{total,shift:null,delays}))
    assert.equal(delays.filter(d=>d===60000).length,1)
    assert.deepEqual(after[0],[970,0])
    assert.equal(result.walk.restartedAfterDrift.observed,54942)
    assert.equal(result.walk.restartedAfterDrift.expected,54943)
    assert.equal(result.walk.limit,970)
    assert.equal(result.totalListings,width===990?54942:54943)
    if(width===990)assert.equal(result.walk.confirmation.sha256,result.walk.sha256)
  }
})
test('a change between the two independent scans restarts both from scratch',async()=>{
  const delays=[]
  const result=await collectCatalog(mixedPages((p,l,o)=>{
    if(l===990 && !o && !delays.includes(60000))p.pagination.total++
  },1,{shift:null,delays}))
  assert.equal(delays.filter(d=>d===60000).length,1)
  assert.deepEqual(result.walk.restartedAfterDrift,{limit:990,offset:0,expected:6200,observed:6201})
  assert.equal(result.walk.confirmation.sha256,result.walk.sha256)
})
test('continuous drift stops after one retry and keeps an auditable scan count',async()=>{
  const delays=[]
  const result=await Promise.allSettled([collectCatalog(mixedPages((p,l,o)=>{
    if(l===970&&o===970)p.pagination.total++
  },0,{shift:null,delays}))])
  assert.equal(result[0].status,'rejected')
  assert.equal(delays.filter(d=>d===60000).length,1)
  const at=new Date(now).toISOString()
  const first=catalogCheck({},result[0],at,'1234')
  assert.deepEqual(first,{checkedAt:at,runId:'1234',failedScans:1,problem:'total-drift',reported:{total:6200,asOf:at},
    drift:{limit:970,offset:970,expected:6200,observed:6201}})
  assert.equal(catalogCheck(first,result[0],at,'1234').failedScans,1)
  const second=catalogCheck(first,result[0],at,'1235')
  assert.equal(second.failedScans,2)
  assert.deepEqual(catalogCheck(second,{status:'fulfilled'},at,'1236'),{checkedAt:at,runId:'1236',failedScans:0})
})
test('pagination errors, jumps and a concurrent rate limit defeat a drift retry',async()=>{
  for(const fault of ['limit','offset','jump','url','cooldown']){
    const delays=[]
    const opts=mixedPages((p,l,o)=>{
      if(l!==970 || o!==970)return
      p.pagination.total+=fault==='jump'?80:1
      if(['limit','offset'].includes(fault))p.pagination[fault]++
      if(fault==='url')p.items[0]={}
    },0,{shift:null,delays})
    const request=opts.request
    opts.request=url=>fault==='cooldown'&&url.endsWith('limit=970&offset=1940')
      ?new Response('',{status:429,headers:{'retry-after':'120'}}):request(url)
    await assert.rejects(collectCatalog(opts),/Bazaar/)
    assert(!delays.includes(60000),fault)
  }
})

test('Dec 28, 60,647 reported and 573 instead of 507. Never count the surplus or repeat a doomed walk',async()=>{
  const delays=[],later=[]
  const opts=mixedPages((p,l,o)=>{
    if(delays.includes(60000))later.push([l,o])
    if(l===970 && o===60140)
      for(let i=0;i<66;i++)p.items.push({resource:resource(60647+i)})
  },0,{total:60647,shift:null,delays})
  const [result]=await Promise.allSettled([collectCatalog(opts)])
  assert.equal(result.status,'rejected')
  assert.deepEqual(later,Array(3).fill([970,60140]))
  const c=catalogCheck({},result,new Date(now).toISOString(),'52329928554')
  assert.equal(c.problem,'unverified')
  assert.equal(c.failedScans,1)
  assert.deepEqual(c.tail,{offset:60140,limit:970,total:60647,expected:507,received:573})
  assert.equal(JSON.stringify(c).includes('resource'),false)
})

test('when the tail settles, start over from zero and never use the probe rows as data',async()=>{
  const delays=[],later=[]
  const opts=mixedPages((p,l,o)=>{
    if(l!==970)return
    if(delays.includes(60000))later.push(o)
    if(o!==5820)return
    if(later.length<2)p.items.push({resource:resource(9000)})
    else if(later.length===2)p.items[1]={resource:resource(9001)}
  },0,{shift:null,delays})
  const r=await collectCatalog(opts)
  assert.deepEqual(later.slice(0,3),[5820,5820,0])
  assert.deepEqual(later.slice(-3),[0,5820,6790])
  assert.equal(r.walk.tailProbes,2)
  assert.equal(r.walk.sha256,urlDigest(Array.from({length:6200},(_,i)=>resource(i))))
  assert.equal(r.totalListings,6200)
  assert.equal(r.walk.emptyNext,true)
})

test('a later small surplus cannot hide a critical overrun, invalid pagination, duplicates or throttling',async()=>{
  for(const mode of ['small','duplicate','offset','throttle','budget','full-scan-conflict']){
    const delays=[],later=[]
    let time=now
    const opts=mixedPages((p,l,o)=>{
      if(l!==970)return
      if(delays.includes(60000))later.push(o)
      if(mode==='full-scan-conflict' && later.length){
        if(o===970)p.items[2]=p.items[3]
        return
      }
      if(o!==5820)return
      for(let i=0;i<(later.length?1:7);i++)p.items.push({resource:resource(7000+i)})
      if(!later.length)return
      if(mode==='duplicate')p.items[0]=p.items[2]
      if(mode==='offset')p.pagination.offset++
      if(mode==='budget')time+=25000
    },0,{shift:null,delays})
    const request=opts.request
    opts.clock=()=>time
    opts.wait=async ms=>{delays.push(ms);time+=ms}
    opts.request=url=>mode==='throttle' && delays.includes(60000)
      ?new Response('',{status:429,headers:{'retry-after':'120'}}):request(url)
    const [result]=await Promise.allSettled([collectCatalog(opts)])
    assert.equal(result.status,'rejected',mode)
    const c=catalogCheck({},result,new Date(now).toISOString(),'2')
    assert.equal(c.problem,mode==='offset'?'invalid-format':'unverified',mode)
    if(mode==='throttle')assert.match(result.reason.message,/cooldown/)
    if(mode==='budget')assert.equal(later.length,1)
    if(mode==='offset')assert.match(result.reason.message,/invalid tail/)
    assert.equal(delays.filter(d=>d===60000).length,1)
  }
})

test('a first-page reading survives a failed walk with its own time and never aliases the verified total',async()=>{
  const at=new Date(now+1000).toISOString()
  const check=async request=>{
    const [result]=await Promise.allSettled([collectCatalog(request)])
    return catalogCheck({},result,at,'900')
  }
  const moving=await check(mixedPages((p,l,o)=>{
    if(l===970 && o===1940)p.items[1]=p.items[2]
  },0,{shift:null}))
  assert.equal(moving.problem,'repeated-url')
  assert.deepEqual(moving.reported,{total:6200,asOf:new Date(now).toISOString()})
  const partial=await check(mixedPages(undefined,3))
  assert.equal(partial.failedScans,0)
  assert.equal(partial.reported.total,6200)
  const missing=await check(fixture(async()=>Response.json({pagination:{total:1},items:[]})))
  assert.equal(missing.reported,undefined)
})

test('only an intact growing suffix can prove tail movement, never substitutions or concurrent gaps',async()=>{
  const expected={movement:'tail-shift',terms:'identity-change','small-terms':'identity-change',
    'small-substitution':'unverified',gap:'unverified',duplicate:'repeated-url',jump:'unverified'}
  for(const mode of Object.keys(expected)){
    const delays=[]
    let probes=0
    const [result]=await Promise.allSettled([collectCatalog(mixedPages((p,l,o)=>{
      if(l!==970)return
      if(mode==='gap' && o===1940)p.items.pop()
      if(mode==='duplicate' && o===1940)p.items[2]={resource:resource(42)}
      if(o!==5820)return
      const extra=delays.includes(60000)?++probes:0
      if(mode.endsWith('terms') && extra)p.items[2].price=2
      if(mode==='small-substitution' && extra)p.items[2]={resource:resource(7001)}
      const start=mode.startsWith('small-')?1:7
      for(let i=0;i<start+extra*(mode==='jump'?20:1);i++)p.items.unshift({resource:resource(9000+i)})
    },0,{shift:null,delays}))])
    const c=catalogCheck({},result,new Date(now).toISOString(),'44')
    assert.equal(result.status,'rejected')
    assert.equal(c.problem,expected[mode],mode)
    if(mode==='movement')assert.equal(c.tail.matched,387)
    assert(!JSON.stringify(c).includes('example'))
    assert(!JSON.stringify(c).includes('tailRows'))
  }
})

test('Dec 28: 61,143 declared, 61,146 rows and one identical boundary overlap give a reference only',async()=>{
  const delays=[]
  let tailReads=0
  const [result]=await Promise.allSettled([collectCatalog(mixedPages((p,l,o)=>{
    if(l!==970)return
    if(o===6790)p.items[0]={resource:resource(6789)}
    if(o===61110){
      for(let j=0;j<3;j++)p.items.push({resource:resource(61143+j)})
      if(++tailReads>1)p.items.unshift({resource:resource(70001)})
    }
  },0,{total:61143,shift:null,delays}))])
  assert.equal(result.status,'rejected')
  const c=catalogCheck({failedScans:1},result,new Date(now).toISOString(),'20261228')
  assert.equal(c.problem,'reference-drift')
  assert.equal(c.reported.total,61143)
  assert.deepEqual(c.reference,{distinct:61145,returned:61146,repeatAt:6790})
  assert.equal(c.tail.received,37)
  assert.equal(c.tail.matched,36)
  assert.equal(tailReads,4)
  assert.doesNotMatch(JSON.stringify(c),/example|resource/)
})

test('tiny discrepancies never excuse a duplicate away from the boundary, a conflict, or a gap',async()=>{
  for(const mode of ['duplicate','terms','gap','larger','second-boundary','two-extra']){
    const [result]=await Promise.allSettled([collectCatalog(mixedPages((p,l,o)=>{
      if(l!==970)return
      if(o===970 && mode!=='two-extra')p.items[mode==='duplicate'?2:0]={resource:resource(969),...(mode==='terms'?{price:7}:{})}
      if(o===1940 && mode==='gap')p.items.pop()
      if(o===2910 && mode==='second-boundary')p.items[0]={resource:resource(2909)}
      if(o===5820)for(let j=0;j<(mode==='larger'?4:mode==='two-extra'?2:3);j++)p.items.push({resource:resource(6200+j)})
    },0,{shift:null}))])
    const c=catalogCheck({},result,new Date(now).toISOString(),'91')
    assert.equal(result.status,'rejected')
    if(mode==='two-extra')assert.equal(c.problem,'reference-drift')
    else if(mode==='terms')assert.equal(c.problem,'identity-change')
    else {
      assert.ok(['unverified','repeated-url','identity-change'].includes(c.problem),mode)
      assert.equal(c.reference,undefined)
    }
  }
})

test('a small overrun first seen on the last retry requires a matching tail within the existing deadline',async()=>{
  for(const mode of ['same','terms','cleared','larger','timeout']){
    const delays=[]
    let probes=0, time=now
    const opts=mixedPages((p,l,o)=>{
      if(l!==970)return
      if(!delays.includes(60000)){
        if(o===970)p.pagination.total++
        return
      }
      if(o!==5820)return
      const extra=mode==='larger'?7:2
      if(++probes===2 && mode==='cleared')return
      for(let j=0;j<extra;j++)p.items.push({resource:resource(6200+j)})
      if(probes===2 && mode==='terms')p.items[0].price=7
      if(mode==='timeout')time+=90000
    },0,{shift:null,delays})
    opts.clock=()=>time
    const [result]=await Promise.allSettled([collectCatalog(opts)])
    assert.equal(result.status,'rejected')
    const c=catalogCheck({failedScans:1},result,new Date(time).toISOString(),'92')
    assert.equal(c.problem,mode==='same'?'reference-drift':mode==='terms'?'identity-change':mode==='larger'?'unverified':'unstable-page',mode)
    assert.equal(c.reported.total,6200)
    if(mode==='same'){
      assert.equal(c.reference.distinct,6202)
      assert.equal(c.tail.matched,382)
    }
    assert.equal(probes,['larger','timeout'].includes(mode)?1:2,mode)
    assert.equal(delays.filter(d=>d===60000).length,1)
  }
})

test('missing declarations count distinct runs only and reset on an official count even if the walk fails',()=>{
  const at=new Date(now).toISOString()
  const failure={status:'rejected',reason:{problem:'unavailable'}}
  const first=catalogCheck({failedScans:5},failure,at,'900')
  assert.equal(first.missingReports,1)
  assert.equal(catalogCheck(first,failure,at,'900').missingReports,1)
  const second=catalogCheck(first,failure,at,'901')
  assert.equal(second.missingReports,2)
  const ok=catalogCheck(second,{status:'rejected',reason:{problem:'repeated-url',reported:{total:62730,asOf:at}}},at,'902')
  assert.equal(ok.missingReports,undefined)
  assert.equal(catalogCheck(ok,failure,at,'903').missingReports,1)
})

test('a malformed Coinbase first page is a format error, not an ordinary timeout',async()=>{
  for(const request of [async()=>new Response('bad json'),pages(1103,1103,p=>p.pagination.total=0)]){
    const [result]=await Promise.allSettled([collectCatalog(fixture(request))])
    const check=catalogCheck({},result,new Date(now).toISOString(),'55')
    assert.equal(check.problem,'invalid-format')
    assert.equal(check.reported,undefined)
  }
})

test('duplicates do not invalidate a declaration, but malformed first pages do',async()=>{
  for(const mode of ['duplicate','invalid']){
    const [result]=await Promise.allSettled([collectCatalog(fixture(pages(1103,1103,p=>{
      p.items[1]=mode==='duplicate'?p.items[0]:{}
    })))])
    const check=catalogCheck({},result,new Date(now).toISOString(),'903')
    assert.equal(check.reported?.total,mode==='duplicate'?1103:undefined)
    assert.equal(check.problem,mode==='duplicate'?'repeated-url':'invalid-format')
  }
})

test('first page declaration survives a short response without publishing its rows',async()=>{
  const [result]=await Promise.allSettled([collectCatalog(fixture(pages(1103,1103,p=>p.items.pop())))])
  assert.equal(result.status,'rejected')
  const check=catalogCheck({},result,new Date(now).toISOString(),'904')
  assert.equal(check.reported.total,1103)
  assert.equal(check.problem,'unstable-page')
})
