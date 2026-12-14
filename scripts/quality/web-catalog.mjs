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

const limit=1000
function changed(message) { throw Object.assign(Error(message),{restart:true}) }
async function scan(opts) {
  let total, offset=0, first, last, overlap
  const hosts=new Map(), seen=new Set()
  const {wait=sleep,clock=Date.now}=opts
  do {
    const rows=await get(catalog+'?limit='+limit+'&offset='+offset,opts,page=>{
      const p=page?.pagination
      if(p?.offset!==offset || p?.limit!==limit || !Number.isSafeInteger(p?.total) || p.total<=0 || p.total>200000)
        throw Error('Bazaar invalid pagination at '+offset)
      if (total!=null && total!==p.total) changed('Bazaar total changed at '+offset)
      const expected=Math.min(limit,p.total-offset)
      const finalShort=offset>0 && expected>1 && offset+expected===p.total && page.items?.length===expected-1
      if(!Array.isArray(page.items) || (!finalShort && page.items.length!==expected))
        throw Error('Bazaar incomplete page at '+offset)
      const batch=page.items.map(item=>{
        const resource=item?.resource || item?.resourceUrl || item?.url
        let host
        try {host=new URL(resource).host} catch {}
        if(!host) throw Error('Bazaar missing provider URL at '+offset)
        // Distinct listings can share a URL. An identical record across pages
        // may indicate a moved boundary, so restart instead of counting it twice.
        return [createHash('sha256').update(JSON.stringify(item)).digest('hex'),host]
      })
      total=p.total
      return batch
    },'Bazaar '+offset)
    if(offset===0)first=rows.slice(0,100).map(([id])=>id)
    for (const [index,[id,host]] of rows.entries()) {
      if(seen.has(id)) {
        // A single repeated boundary record is only admissible after both
        // adjacent pages independently agree at a second page size.
        if(overlap || index!==0 || id!==last?.at(-1)?.[0])
          changed('Bazaar repeated listing at offset '+offset)
        overlap={offset,left:last.slice(-100),right:rows.slice(0,100)}
        continue
      }
      seen.add(id)
      hosts.set(host,(hosts.get(host)||0)+1)
    }
    offset+=rows.length
    last=rows
    if(rows.length<limit)break
    if(offset<total) await wait(250)
  } while(offset<total)
  // The upstream total can exceed the accessible catalog by one. Only accept
  // that specific terminal condition after independently proving the boundary.
  if(offset!==total || overlap) {
    const verifyPage=async (start,expected)=>{
      await wait(250)
      await get(catalog+'?limit=100&offset='+start,opts,page=>{
        const p=page?.pagination
        if(p?.limit!==100 || p?.offset!==start || p.total!==total || !Array.isArray(page.items) ||
          page.items.length!==expected.length || page.items.some((x,i)=>createHash('sha256').update(JSON.stringify(x)).digest('hex')!==expected[i]))
          changed('Bazaar boundary could not be verified at '+start)
      },'Bazaar verification')
    }
    if(total-offset+Number(!!overlap)!==1 || last.length===0)throw Error('Bazaar gap')
    const base=Math.floor((offset-1)/100)*100
    if(overlap){
      await verifyPage(overlap.offset-100,overlap.left.map(([id])=>id))
      await verifyPage(overlap.offset,overlap.right.map(([id])=>id))
    }
    if(base!==overlap?.offset)await verifyPage(base,last.slice(-(offset-base)).map(([id])=>id))
    await verifyPage(base+100,[])
    await verifyPage(0,first)
  }
  const [a,b=0]=[...hosts.values()].sort((a,b)=>b-a)
  return {asOf:new Date(clock()).toISOString(),uniqueProviders:hosts.size,totalListings:seen.size,
    reportedTotal:total,returnedListings:offset,unreturnedListings:total-offset,
    duplicateListings:offset-seen.size,...(overlap?{duplicateOffset:overlap.offset}:{}),
    top2ListingSharePct:Math.round((a+b)/seen.size*100),
    note:'Coinbase x402 Bazaar. Only returned listings and observed hosts are counted. Listings do not prove payments.'+
      (overlap?' One identical listing appeared on both sides of a page boundary at two page sizes and was counted once.':'')+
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
