// Public, unauthenticated sources. Keep retries local to these two sections.
import {createHash} from 'node:crypto'
const DAY = 86400000
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const isoDay = ms => new Date(ms).toISOString().slice(0,10)
const catalog = 'https://api.cdp.coinbase.com/platform/v2/x402/discovery/resources'
const npm = ['x402','@x402/core','@coinbase/x402','agent0-sdk','@virtuals-protocol/acp-node','@virtuals-protocol/acp-node-v2']
const pypi = ['x402','cdp-sdk','virtuals-acp']

export function retryDelay(value, now=Date.now()) {
  if (!value) return 0
  const ms = /^\d+$/.test(value) ? Number(value)*1000 : Date.parse(value)-now
  return Number.isFinite(ms) ? Math.max(ms,0) : 0
}

async function get(url, {request=fetch, wait=sleep, clock=Date.now, deadline}, validate, service) {
  for (let attempt=0; ; attempt++) {
    const remaining=deadline==null ? 30000 : Math.min(30000,deadline-clock())
    if(remaining<=0) throw Error(service+' recovery time exhausted')
    let response
    try {
      response=await request(url, {signal:AbortSignal.timeout(remaining),redirect:'error',
        headers:{'User-Agent':'AgentEconomy/1.0 (+https://agenteconomy.to)','Accept':'application/json'}})
      if(!response.ok) {
        await response.body?.cancel()
        throw Error(service+' HTTP '+response.status)
      }
      return validate(await response.json())
    } catch (e) {
      const status=response?.status
      if (attempt>=2 || e.restart || (status>=400 && status<500 && ![408,429].includes(status))) throw e
      const delay=retryDelay(response?.headers.get('retry-after'),clock())
      // Respect the upstream cooldown. If it is long, leave this section for the next run.
      const capped=service.startsWith('PyPI') ? 120000 : 10000
      if(delay>capped) throw Error(service+' retry deferred for upstream cooldown')
      const backoff=status===429 && service.startsWith('PyPI') ? 60000*(attempt+1) : 1600*(attempt+1)
      const pause=Math.max(delay,backoff)
      if(deadline!=null && clock()+pause>=deadline) throw Error(service+' recovery time exhausted')
      await wait(pause)
    }
  }
}

const fingerprint=item=>createHash('sha256').update(JSON.stringify(item)).digest('hex')
export const urlDigest=urls=>fingerprint([...urls].sort())
function changed(message) { throw Object.assign(Error(message),{restart:true}) }
async function scan(opts) {
  let total, offset=0, limit=1000, first, last, overlap, pages=0
  const hosts=new Map(), seen=new Set(), urls=new Map()
  const {wait=sleep,clock=Date.now}=opts
  do {
    const rows=await get(catalog+'?limit='+limit+'&offset='+offset,opts,page=>{
      const p=page?.pagination
      if(p?.offset!==offset || !Number.isSafeInteger(p.limit) || p.limit<20 || p.limit>1000 ||
          p.limit%10 || (pages && p.limit!==limit) || !Number.isSafeInteger(p.total) || p.total<=0 || p.total>200000)
        throw Error('Bazaar invalid pagination at '+offset)
      if (total!=null && total!==p.total) changed('Bazaar total changed at '+offset)
      const expected=Math.min(p.limit,p.total-offset)
      const finalShort=offset>0 && expected>1 && offset+expected===p.total && page.items?.length===expected-1
      if(total>=4000 && Array.isArray(page.items) && page.items.length!==expected && !finalShort)
        changed('Bazaar page length changed at '+offset)
      if(!Array.isArray(page.items) || (!finalShort && page.items.length!==expected))
        throw Error('Bazaar incomplete page at '+offset)
      const batch=page.items.map(item=>{
        const resource=item?.resource || item?.resourceUrl || item?.url
        let host
        try {host=new URL(resource).host} catch {}
        if(typeof resource!=='string' || !host) throw Error('Bazaar missing provider URL at '+offset)
        return [fingerprint(item),host,resource,item.id]
      })
      // Never accept the width or total from a failed response.
      total=p.total
      limit=p.limit
      return batch
    },'Bazaar '+offset)
    pages++
    // On large catalogs offset pages can belong to different upstream caches.
    // A retry must change the page boundaries, not replay the same cached walk.
    if(!offset && total>=4000 && limit===1000) opts.largeCatalog=true
    if(!offset)first=rows.map(([id])=>id)
    for (const [index,[id,host,url,key]] of rows.entries()) {
      if(seen.has(id)) {
        if(overlap || index!==0 || id!==last?.at(-1)?.[0])
          changed('Bazaar repeated listing at offset '+offset)
        overlap={offset,left:last,right:rows}
        continue
      }
      // A price or timestamp change does not establish a second listing.
      // Only explicit, distinct listing IDs can disambiguate a reused URL.
      let keys=urls.get(url)
      if(!keys)urls.set(url,keys=new Set())
      const identity=typeof key==='string' && key.trim() || (Number.isSafeInteger(key)?String(key):null)
      if(keys.size && (!identity || keys.has(null) || keys.has(identity)))
        changed('Bazaar ambiguous repeated resource at '+offset)
      keys.add(identity)
      seen.add(id)
      hosts.set(host,(hosts.get(host)||0)+1)
    }
    offset+=rows.length
    last=rows
    if(rows.length<limit)break
    if(offset<total)await wait(250)
  } while(offset<total)

  const verifyPage=async (start,width,expected)=>{
    await wait(250)
    await get(catalog+'?limit='+width+'&offset='+start,opts,page=>{
      const p=page?.pagination
      if(p?.limit!==width || p.offset!==start || p.total!==total || !Array.isArray(page.items) ||
          page.items.length!==expected.length || page.items.some((x,i)=>fingerprint(x)!==expected[i]))
        changed('Bazaar boundary could not be verified at '+start)
    },'Bazaar verification')
  }
  let crossWidth
  if(offset!==total || overlap) {
    if(total-offset+Number(!!overlap)!==1 || last.length===0 || limit!==1000) {
      if(opts.largeCatalog) changed('Bazaar gap')
      throw Error('Bazaar gap')
    }
    const base=Math.floor((offset-1)/100)*100
    if(overlap){
      const {left,right,offset:at}=overlap
      await verifyPage(at-100,100,left.slice(-100).map(([id])=>id))
      await verifyPage(at,100,right.slice(0,100).map(([id])=>id))
      // Re-reading on the same boundary cannot exclude a missing resource.
      // Require a single response that includes BOTH sides of that boundary.
      crossWidth=[90,110,130,170,190].find(width=>at%width)
      const n=at%crossWidth
      await verifyPage(at-n,crossWidth,[...left.slice(-n),...right.slice(0,crossWidth-n)].map(([id])=>id))
    }
    if(base!==overlap?.offset)await verifyPage(base,100,last.slice(-(offset-base)).map(([id])=>id))
    await verifyPage(base+100,100,[])
  }
  await verifyPage(0,limit,first)
  const [a,b=0]=[...hosts.values()].sort((a,b)=>b-a)
  return {asOf:new Date(clock()).toISOString(),uniqueProviders:hosts.size,totalListings:seen.size,
    reportedTotal:total,returnedListings:offset,unreturnedListings:total-offset,
    duplicateListings:offset-seen.size,...(overlap?{duplicateOffset:overlap.offset}:{}),
    walk:{pages,limit,total,headRechecked:true,distinctUrls:urls.size,sha256:urlDigest(urls.keys()),
      ...(overlap?{crossWidth}:{})},
    top2ListingSharePct:Math.round((a+b)/seen.size*100),
    note:'Coinbase x402 Bazaar. Only returned listings and observed hosts are counted. Listings do not prove payments.'+
      (overlap?' One identical listing appeared on both sides of a page boundary and was counted once.':'')+
      (offset!==total?' The API reports one more listing than its verified final page returns.':'')}
}

const unstablePage=message=>Object.assign(Error(message),{retryCatalog:true})

// Keep scan state beside the snapshot. A failed walk must not change its
// timestamp, counts or evidence. Never persist URLs or exception bodies.
export function catalogCheck(previous,result,checkedAt,runId) {
  const check={checkedAt}
  if (/^[1-9]\d{0,19}$/.test(runId)) check.runId=String(runId)
  if(result.status==='fulfilled') return {...check,failedScans:0}
  const prior=previous?.failedScans
  const failures=Number.isSafeInteger(prior) && prior>0 ? prior : 0
  const same=check.runId && check.runId===previous?.runId && failures
  const e=result.reason
  return {...check,failedScans:same?failures:Math.min(failures+1,Number.MAX_SAFE_INTEGER),
    problem:e?.drift?'total-drift':e?.retryCatalog?'unstable-page':'unverified',
    ...(e?.drift?{drift:e.drift}:{})}
}
// The provider rounds offsets down to multiples of the requested limit.
// Only replace a short page or shifted pair between matching anchors.
async function rescan(opts,width=970,expectedTotal) {
  const alternate=width===970?990:970, guard=32, {wait=sleep,clock=Date.now}=opts
  const maxRepairs=2
  let total=expectedTotal
  const page=(offset,limit,settings=opts)=>get(catalog+'?limit='+limit+'&offset='+offset,settings,data=>{
    const p=data?.pagination
    if(p?.limit!==limit || p.offset!==offset || !Number.isSafeInteger(p.total) ||
       p.total<4000 || p.total>200000)
      changed('Bazaar invalid independent pagination at '+offset+' (width '+limit+')')
    const expected=Math.max(0,Math.min(limit,p.total-offset))
    if(!Array.isArray(data.items))throw Error('Bazaar missing items at '+offset)
    if(total!=null && p.total!==total) {
      const drift={offset,limit,expected:total,observed:p.total}
      const message='Bazaar total changed at '+offset+' (width '+limit+', expected '+total+', got '+p.total+')'
      // Only a small, otherwise valid revision can restart a census. Never
      // retry this page in isolation or carry a repair into a new revision.
      if(Math.abs(p.total-total)>Math.min(50,Math.floor(total/1000)) ||
         data.items.length!==expected || data.items.some(row=>{
           try { return !new URL(row?.resource || row?.resourceUrl || row?.url).host } catch { return true }
         })) changed(message)
      throw Object.assign(unstablePage(message),{restart:true,drift})
    }
    const missing=expected-data.items.length
    const interior=offset>0 && offset+limit<p.total
    // A small end-of-directory discrepancy needs a second, complete URL census.
    // Never trim an overrun to the reported total, even on the last page.
    if(missing<0 || (missing && !interior && (!offset || missing>Math.min(50,Math.floor(p.total/1000)))))
      throw unstablePage('Bazaar incomplete independent page at '+offset+' (expected '+expected+', got '+data.items.length+')')
    const rows=data.items.map(item=>{
      const url=item?.resource || item?.resourceUrl || item?.url
      let host
      try {host=new URL(url).host} catch {}
      if(typeof url!=='string' || !host) throw Error('Bazaar invalid resource at '+offset)
      return {id:fingerprint(item),host,url}
    })
    // Let get() retry this exact page first. Only well-formed short interior
    // responses qualify for a bounded repair, never a changed total or HTTP error.
    if(interior && missing)
      throw Object.assign(unstablePage('Bazaar incomplete independent page at '+offset),{shortPage:{offset,rows}})
    total=p.total
    return rows
  },'Bazaar '+offset)
  const gaps=[]
  async function range(start,end,limit,settings=opts) {
    const rows=[]
    for(let i=start;i<end;i+=3*limit) {
      await wait(250)
      const offsets=[i,i+limit,i+2*limit].filter(n=>n<end)
      const batch=await Promise.allSettled(offsets.map(n=>page(n,limit,settings)))
      // Never let a repairable hole mask a sibling's throttle or invalid response.
      const fatal=batch.find(a=>a.status==='rejected' && !a.reason?.retryCatalog)
      if(fatal) throw fatal.reason
      for(const answer of batch) {
        if(answer.status==='fulfilled') rows.push(...answer.value)
        else {
          if(!answer.reason.shortPage || limit!==width || gaps.length>=maxRepairs) throw answer.reason
          gaps.push(answer.reason.shortPage)
          rows.push(...Array(width).fill(null)) // preserve offsets until verification
        }
      }
    }
    return rows
  }
  const first=await page(0,width)
  const rows=first.concat(await range(width,total,width))
  const matches=(a,b)=>a.length===b.length && a.every((r,i)=>r.id===b[i].id)
  const repairs=[], windows=[]
  async function replace(start,end,partial) {
    // Anchors must be original, unaffected observations. Do not chain repairs.
    if(windows.length>=maxRepairs || start<guard || end+guard>rows.length ||
       windows.some(w=>start-guard<w.end && end+guard>w.start) ||
       rows.slice(start-guard,start).includes(null) || rows.slice(end,end+guard).includes(null))
      changed('Bazaar missing independent anchors at '+start)
    // Do not reuse the 970/990 census pages to fill a gap. Each side must
    // cross the original boundary with a full guard in the same response.
    const widths=width===970?[980,960,940,920]:[950,930,910,890]
    const limit=partial ? widths.find(n=>[start,end].every(b=>b%n>=guard && b%n<=n-guard)) : alternate
    if(!limit)changed('Bazaar cannot span short page at '+start)
    const base=Math.floor((start-guard)/limit)*limit
    const settings=partial ? {...opts,deadline:Math.min(opts.deadline??Infinity,clock()+30000)} : opts
    const check=await range(base,end+guard,limit,settings)
    const lo=start-base,hi=end-base
    if(!matches(check.slice(lo-guard,lo),rows.slice(start-guard,start)) ||
       !matches(check.slice(hi,hi+guard),rows.slice(end,end+guard)))
      changed('Bazaar anchors changed at '+start)
    const block=check.slice(lo,hi)
    if(partial) {
      // A missing item can occur anywhere. All observed records must still
      // appear in the same order, including their metadata.
      let n=0
      for(const row of block) if(row.id===partial[n]?.id)n++
      if(n!==partial.length) changed('Bazaar short page changed at '+start)
    }
    rows.splice(start,end-start,...block)
    windows.push({start,end})
    return limit
  }
  const refilledPages=[]
  for(const {offset,rows:partial} of gaps) {
    const limit=await replace(offset,offset+width,partial)
    refilledPages.push({offset,missing:width-partial.length,limit})
  }
  for(let at=width;at<total;at+=width) {
    if(!rows[at]) changed('Bazaar missing terminal page at '+at)
    const left=rows.slice(at-width,at)
    const k=left.findIndex(r=>r.id===rows[at].id)
    if(k<0)continue
    const start=at-width, end=at+width
    if(width-k>64 ||
        !matches(left.slice(k),rows.slice(at,at+width-k)))
      throw unstablePage('Bazaar ambiguous shift at '+at)
    await replace(start,end)
    repairs.push(at)
  }
  const urls=new Set(rows.map(r=>r.url))
  // Neither deduplicate a partial response nor union two different walks.
  if(urls.size!==rows.length)
    throw unstablePage('Bazaar independent scan still contains repeated resources')
  const tail=Math.floor((total-1)/width)*width
  if(!matches(await page(0,width),first) ||
     !matches(await page(tail,width),rows.slice(tail)) || (await page(tail+width,width)).length)
    changed('Bazaar independent scan boundary changed')
  const missing=total-rows.length,sha256=urlDigest(urls)
  let confirmation
  if(missing && width===970) {
    const other=await rescan(opts,alternate,total)
    if(other.reportedTotal!==total || other.totalListings!==rows.length || other.walk.sha256!==sha256)
      changed('Bazaar independent URL sets differ')
    confirmation={limit:alternate,pages:other.walk.pages,sha256,returned:rows.length,total}
    if(other.walk.refilledPages) confirmation.refilledPages=other.walk.refilledPages
  }
  const hosts=new Map()
  for(const {host} of rows) hosts.set(host,(hosts.get(host)||0)+1)
  const [a,b=0]=[...hosts.values()].sort((a,b)=>b-a)
  return {asOf:new Date(clock()).toISOString(),uniqueProviders:hosts.size,totalListings:rows.length,
    reportedTotal:total,returnedListings:rows.length,unreturnedListings:missing,duplicateListings:0,
    walk:{pages:Math.ceil(total/width),limit:width,total,headRechecked:true,tailRechecked:true,
      distinctUrls:urls.size,sha256,repairs,alternate,guard,emptyNext:true,...(confirmation?{confirmation}:{}),
      ...(refilledPages.length?{refilledPages}:{})},
    top2ListingSharePct:Math.round((a+b)/rows.length*100),
    note:'Coinbase x402 Bazaar. Only observed unique URLs and hosts are counted. Listings do not prove payments.'+
      (missing?' The API reports '+missing+' more listings than the directory returned.':'')}
}

// One shared recovery budget, including drift in a confirmation or repair.
export async function collectCatalog(opts={}) {
  const attempt={...opts,largeCatalog:false}
  const {wait=sleep,clock=Date.now}=opts
  try {return await scan(attempt)}
  catch(e) {
    if(!e.restart) throw e
    await wait(2500)
    if(!attempt.largeCatalog) return scan(opts)
  }
  try {return await rescan(opts)}
  catch(e) {
    if(!e.retryCatalog) throw e
    const delay=60000
    await wait(delay)
    const result=await rescan({...opts,deadline:Math.min(opts.deadline??Infinity,clock()+90000)})
    result.walk.delayedRetryMs=delay
    if(e.drift) result.walk.restartedAfterDrift=e.drift
    return result
  }
}

export async function collectDownloads(prev,opts={}) {
  const {clock=Date.now,wait=sleep}=opts
  const now=clock(), age=now-Date.parse(prev?.asOf)
  // PyPI Stats updates once daily. Keep the original asOf on cached rows.
  if(age>=0 && age<DAY && prev.basketVersion===1 && Array.isArray(prev.components)) {
    const remaining=new Set([...npm.map(k=>'npm/'+k),...pypi.map(k=>'pypi/'+k)])
    if(prev.components.every(c=>Number.isSafeInteger(c?.weeklyAvg4w) && c.weeklyAvg4w>=0 &&
        remaining.delete(c.registry+'/'+c.pkg)) && !remaining.size &&
        Number.isSafeInteger(prev.totalWeeklyAvg4w) && prev.totalWeeklyAvg4w>=1000 &&
        prev.components.reduce((s,c)=>s+c.weeklyAvg4w,0)===prev.totalWeeklyAvg4w) return prev
  }
  const end=now-2*DAY, start=end-27*DAY, components=[]
  for(const pkg of npm) {
    const url='https://api.npmjs.org/downloads/range/'+isoDay(start)+':'+isoDay(end)+'/'+encodeURIComponent(pkg)
    const total=await get(url,opts,data=>{
      if (data?.package!==pkg || data.downloads?.length!==28 ||
          data.downloads.some((r,i)=>r.day!==isoDay(start+i*DAY) || !Number.isSafeInteger(r.downloads) || r.downloads<0))
        throw Error('Incomplete npm window for '+pkg)
      return data.downloads.reduce((s,d)=>s+d.downloads,0)
    },'npm '+pkg)
    components.push({registry:'npm',pkg,weeklyAvg4w:Math.round(total/4)})
    await wait(300)
  }
  for(const [i,pkg] of pypi.entries()) {
    if(i)await wait(60000)
    const total=await get('https://pypistats.org/api/packages/'+pkg+'/recent',opts,data=>{
      const n=data?.data?.last_month
      if(data?.package!==pkg || data.type!=='recent_downloads' || !Number.isSafeInteger(n) || n<0)
        throw Error('Invalid PyPI count for '+pkg)
      return n
    },'PyPI '+pkg)
    components.push({registry:'pypi',pkg,weeklyAvg4w:Math.round(total*7/30)})
  }
  const totalWeeklyAvg4w=components.reduce((s,c)=>s+c.weeklyAvg4w,0)
  if(!Number.isSafeInteger(totalWeeklyAvg4w) || totalWeeklyAvg4w<1000)throw Error('Implausible developer download total')
  return {asOf:new Date(clock()).toISOString(),totalWeeklyAvg4w,
    components:components.sort((a,b)=>b.weeklyAvg4w-a.weeklyAvg4w),basketVersion:1,
    note:'Weekly SDK download estimate across a fixed nine-package basket. npm uses 28 complete days and PyPI scales last_month by 7/30. Includes CI traffic, not a count of people.'}
}
