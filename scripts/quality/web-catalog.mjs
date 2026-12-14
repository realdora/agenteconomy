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

async function get(url, {request=fetch, wait=sleep, clock=Date.now}, validate, service) {
  for (let attempt=0; ; attempt++) {
    let response
    try {
      response=await request(url, {signal:AbortSignal.timeout(30000),redirect:'error',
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
      await wait(Math.max(delay,backoff))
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
    if(total-offset+Number(!!overlap)!==1 || last.length===0 || limit!==1000)throw Error('Bazaar gap')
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

// No mixing catalog revisions and no counting incomplete scans. On a moving
// page boundary retry from scratch at most once, then use the previous snapshot.
export async function collectCatalog(opts={}) {
  try {return await scan(opts)}
  catch(e) {
    if(!e.restart) throw e
    await (opts.wait || sleep)(2500)
    return scan(opts)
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
