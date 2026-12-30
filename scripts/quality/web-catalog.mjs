// Public, unauthenticated sources. Keep retries local to these two sections.
import {createHash} from 'node:crypto'
import {referenceMargin,validTotal} from './catalog-health.mjs'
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

async function get(url, {request=fetch, wait=sleep, clock=Date.now, deadline, diagnostics, stop}, validate, service) {
  for (let attempt=0; ; attempt++) {
    const remaining=deadline==null ? 30000 : Math.min(30000,deadline-clock())
    if(stop?.aborted || remaining<=0) throw Error(service+' recovery time exhausted')
    if(diagnostics){diagnostics.requests++; if(attempt)diagnostics.httpRetries++}
    let response
    try {
      const timeout=AbortSignal.timeout(remaining)
      response=await request(url, {signal:stop?AbortSignal.any([stop,timeout]):timeout,redirect:'error',
        headers:{'User-Agent':'AgentEconomy/1.0 (+https://agenteconomy.to)','Accept':'application/json'}})
      if(!response.ok) {
        await response.body?.cancel()
        throw Error(service+' HTTP '+response.status)
      }
      return validate(await response.json())
    } catch (e) {
      if(diagnostics && e instanceof Error) {
        const offset=new URL(url).searchParams.get('offset')
        if(offset!==null)e.offset=Number(offset)
      }
      const status=response?.status
      if (stop?.aborted || attempt>=2 || e.restart || (status>=400 && status<500 && ![408,429].includes(status))) throw e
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

// The first page is authoritative only for pagination.total. A short page
// cannot supply verified rows, but a well-formed response still declares a count.
export async function collectDeclaration(opts={}) {
  const {clock=Date.now}=opts
  try {
    return await get(catalog+'?limit=20&offset=0',opts,body=>{
      const p=body?.pagination
      if(p?.limit!==20 || p.offset!==0 || !validTotal(p.total) ||
        !Array.isArray(body.items) || !body.items.length || body.items.length>20)
        changed('Bazaar invalid declaration','invalid-format')
      if(!body.items.every(item=>{
        const url=item?.resource || item?.resourceUrl || item?.url
        return typeof url==='string' && URL.canParse(url) && !!new URL(url).host
      }))changed('Bazaar invalid resource schema','invalid-format')
      return {total:p.total,asOf:new Date(clock()).toISOString()}
    },'Bazaar total')
  }catch(e) {
    if(e instanceof SyntaxError || / HTTP 4(?!08|29)\d\d$/.test(e?.message))
      e.problem='invalid-format'
    throw e
  }
}

// Diagnostics are counts and offsets only. A partial walk must never look
// complete, and a comparison that did not run is unknown, not zero.
function startWalk(opts,limit) {
  const walk={limit,phase:'pages',reported:null,returned:null,distinctUrls:null,domains:null,
    headRechecked:null,tailRechecked:null,emptyNext:null}
  opts.diagnostics?.walks.push(walk)
  return walk
}
function countRows(walk,rows) {
  walk.returned=rows.length
  walk.distinctUrls=new Set(rows.map(r=>r.url)).size
  walk.domains=new Set(rows.map(r=>r.host)).size
}
function differences(left,right) {
  const only=(a,b)=>{
    const domains=new Set()
    let urls=0
    for(const url of a.keys())if(!b.has(url)){
      urls++
      domains.add(new URL(url).host)
    }
    return {urls,affectedDomains:domains.size}
  }
  const hosts=rows=>new Set(Array.from(rows.keys(),url=>new URL(url).host))
  const a=hosts(left),b=hosts(right)
  const exclusive=(from,to)=>[...from].filter(host=>!to.has(host)).length
  return {only970:{...only(left,right),exclusiveDomains:exclusive(a,b)},
    only990:{...only(right,left),exclusiveDomains:exclusive(b,a)}}
}

const fingerprint=item=>createHash('sha256').update(JSON.stringify(item)).digest('hex')
export const urlDigest=urls=>fingerprint([...urls].sort())
function changed(message,problem='unverified') { throw Object.assign(Error(message),{restart:true,problem}) }

// Only the returned catalog count and hosts are published. At a known position,
// edits to top-level display text or refresh time do not change the listing.
// Keep the raw URL, explicit ID, method, payment terms and ALL unknown fields.
// Never use the relaxed comparison to collapse two observations in a page.
function listing(item,offset) {
  const url=item?.resource || item?.resourceUrl || item?.url
  let host
  try {host=new URL(url).host} catch {}
  if(typeof url!=='string' || !host) throw Error('Bazaar invalid resource at '+offset)
  const raw=fingerprint(item)
  const stable={...item}
  let hasDisplay=false
  for(const field of ['lastUpdated','title','description']) {
    if(typeof stable[field]==='string' || (field==='lastUpdated' && Number.isSafeInteger(stable[field]))) {
      delete stable[field]
      hasDisplay=true
    }
  }
  return {url,host,key:item.id,raw,id:hasDisplay?fingerprint(stable):raw}
}

// A duplicate URL alone is reference noise. Conflicting terms for the
// same listing still require attention. Only inspect already-rejected rows.
function duplicateProblem(rows) {
  const identities=new Map()
  for(const row of rows){
    const key=JSON.stringify([row.url,row.key??null])
    if(identities.has(key) && identities.get(key)!==row.id)return 'identity-change'
    identities.set(key,row.id)
  }
  return 'repeated-url'
}

function comparison() {
  let displayChanges=0
  function same(a,b) {
    if(!a || !b || a.id!==b.id)return false
    if(a.raw!==b.raw)displayChanges++
    return true
  }
  const matches=(a,b)=>a.length===b.length && a.every((r,i)=>same(r,b[i]))
  return {same,matches,evidence:()=>displayChanges?{displayChanges}:{}}
}

async function scan(opts) {
  const walk=startWalk(opts,1000)
  let total, offset=0, limit=1000, first, last, overlap, pages=0
  const hosts=new Map(), seen=new Set(), urls=new Map()
  const compare=comparison()
  const {wait=sleep,clock=Date.now}=opts
  do {
    walk.offset=offset
    const rows=await get(catalog+'?limit='+limit+'&offset='+offset,opts,page=>{
      const p=page?.pagination
      if(p?.offset!==offset || !Number.isSafeInteger(p.limit) || p.limit<20 || p.limit>1000 ||
          p.limit%10 || (pages && p.limit!==limit) || !Number.isSafeInteger(p.total) || p.total<=0 || p.total>200000)
        throw Error('Bazaar invalid pagination at '+offset)
      walk.reported??=p.total
      if (total!=null && total!==p.total) changed('Bazaar total changed at '+offset)
      const expected=Math.min(p.limit,p.total-offset)
      const finalShort=offset>0 && expected>1 && offset+expected===p.total && page.items?.length===expected-1
      if(total>=4000 && Array.isArray(page.items) && page.items.length!==expected && !finalShort)
        changed('Bazaar page length changed at '+offset)
      if(!Array.isArray(page.items)) throw Error('Bazaar missing items at '+offset)
      const batch=page.items.map(item=>listing(item,offset))
      if(!finalShort && batch.length!==expected) {
        // Preserve a valid declaration without accepting any incomplete rows.
        if(!offset && batch.length && batch.length<expected) {
          opts.recordHead(p.total,batch)
          if(expected-batch.length<=referenceMargin(p.total))
            throw Object.assign(Error('Bazaar incomplete page at '+offset),{problem:'unstable-page'})
        }
        throw Error('Bazaar incomplete page at '+offset)
      }
      // Never accept a failed page into the scan.
      total=p.total
      limit=p.limit
      return batch
    },'Bazaar '+offset)
    pages++
    // On large catalogs offset pages can belong to different upstream caches.
    // A retry must change the page boundaries, not replay the same cached walk.
    if(!offset && total>=4000 && limit===1000) opts.largeCatalog=true
    if(!offset){first=rows;opts.recordHead(total,rows)}
    for (const [index,{raw:id,id:stable,host,url,key}] of rows.entries()) {
      if(seen.has(id)) {
        if(overlap || index!==0 || id!==last?.at(-1)?.raw)
          changed('Bazaar repeated listing at offset '+offset,'repeated-url')
        overlap={offset,left:last,right:rows}
        continue
      }
      // A price or timestamp change does not establish a second listing.
      // Only explicit, distinct listing IDs can disambiguate a reused URL.
      let keys=urls.get(url)
      if(!keys)urls.set(url,keys=new Map())
      const identity=typeof key==='string' && key.trim() || (Number.isSafeInteger(key)?String(key):null)
      if(keys.size && (!identity || keys.has(null) || keys.has(identity)))
        changed('Bazaar ambiguous repeated resource at '+offset,
          keys.has(identity) && keys.get(identity)!==stable?'identity-change':'repeated-url')
      keys.set(identity,stable)
      seen.add(id)
      hosts.set(host,(hosts.get(host)||0)+1)
    }
    offset+=rows.length
    Object.assign(walk,{limit,returned:offset,distinctUrls:urls.size,domains:hosts.size})
    last=rows
    if(rows.length<limit)break
    if(offset<total)await wait(250)
  } while(offset<total)

  const verifyPage=async (start,width,expected)=>{
    walk.phase=start===0?'head':'boundary'
    walk.offset=start
    await wait(250)
    await get(catalog+'?limit='+width+'&offset='+start,opts,page=>{
      const p=page?.pagination
      if(p?.limit!==width || p.offset!==start || p.total!==total || !Array.isArray(page.items) ||
          page.items.length!==expected.length)
        changed('Bazaar boundary could not be verified at '+start)
      const actual=page.items.map(item=>listing(item,start))
      const ok=compare.matches(actual,expected)
      if(start===0)walk.headRechecked=ok
      if(!ok)changed('Bazaar boundary changed at '+start,conflict(actual,expected))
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
      await verifyPage(at-100,100,left.slice(-100))
      await verifyPage(at,100,right.slice(0,100))
      // Re-reading on the same boundary cannot exclude a missing resource.
      // Require a single response that includes BOTH sides of that boundary.
      crossWidth=[90,110,130,170,190].find(width=>at%width)
      const n=at%crossWidth
      await verifyPage(at-n,crossWidth,[...left.slice(-n),...right.slice(0,crossWidth-n)])
    }
    if(base!==overlap?.offset)await verifyPage(base,100,last.slice(-(offset-base)))
    await verifyPage(base+100,100,[])
  }
  await verifyPage(0,limit,first)
  Object.assign(walk,{phase:'verified',headRechecked:true})
  const [a,b=0]=[...hosts.values()].sort((a,b)=>b-a)
  return {asOf:new Date(clock()).toISOString(),uniqueProviders:hosts.size,totalListings:seen.size,
    reportedTotal:total,returnedListings:offset,unreturnedListings:total-offset,
    duplicateListings:offset-seen.size,...(overlap?{duplicateOffset:overlap.offset}:{}),
    walk:{pages,limit,total,headRechecked:true,distinctUrls:urls.size,sha256:urlDigest(urls.keys()),
      ...compare.evidence(),...(overlap?{crossWidth}:{})},
    top2ListingSharePct:Math.round((a+b)/seen.size*100),
    note:'Coinbase x402 Bazaar. Only returned listings and observed hosts are counted. Listings do not prove payments.'+
      (overlap?' One identical listing appeared on both sides of a page boundary and was counted once.':'')+
      (offset!==total?' The API reports one more listing than its verified final page returns.':'')}
}

// Retry eligibility and email urgency are separate. A failed second census
// containing conflicting data must not be silenced as a routine short page.
const unstablePage=(message,problem='unstable-page')=>Object.assign(Error(message),{retryCatalog:true,problem})
const pagingOnly=e=>['unstable-page','page-shift','reference-drift'].includes(e?.problem)
const unavailable=e=>e?.name==='TimeoutError' || (e instanceof TypeError && /fetch|network/i.test(e.message)) ||
  / HTTP (408|429|5\d\d)$|retry deferred|recovery time exhausted/.test(e?.message)
function conflict(a,b) {
  // A reordered page may ALSO contain revised payment terms. Compare the
  // shared identities, not just URLs in matching array positions.
  const key=r=>JSON.stringify([r.url,r.key??null])
  const prior=new Map(b.map(r=>[key(r),r.id]))
  const unique=(rows)=>new Set(rows.map(r=>r.url)).size===rows.length
  if(unique(a) && unique(b)){
    const urls=new Map(b.map(r=>[r.url,r.id]))
    if(a.some(r=>urls.has(r.url) && urls.get(r.url)!==r.id))return 'identity-change'
  }
  return (a.length===b.length && a.every((r,i)=>r.url===b[i].url)) ||
    a.some(r=>prior.has(key(r)) && prior.get(key(r))!==r.id) ? 'identity-change':'url-change'
}

// Prove a small offset shift with two complete, unique ordered anchors. A
// single substituted URL, changed terms or truncated anchor cannot qualify.
// This only authorizes a fresh census. Never splice a mismatched block.
function shiftedAnchors(check,lo,hi,left,right) {
  const guard=left.length
  if(right.length!==guard || new Set(check.map(r=>r.url)).size!==check.length)return
  const shift=(anchor,pos)=>{
    const at=check.findIndex(r=>r.id===anchor[0].id)
    if(at>=0 && Math.abs(at-pos)<=8 && anchor.every((r,i)=>check[at+i]?.id===r.id))return at-pos
  }
  const before=shift(left,lo-guard), after=shift(right,hi)
  if(before!==undefined && after!==undefined && (before || after))return {before,after,guard}
}

// Keep scan state beside the snapshot. A failed walk must not change its
// timestamp, counts or evidence. Never persist URLs or exception bodies.
export function catalogCheck(previous,result,checkedAt,runId) {
  const check={checkedAt}
  if (/^[1-9]\d{0,19}$/.test(runId)) check.runId=String(runId)
  if(result.status==='fulfilled') {
    const cat=result.value
    if(cat?.reportedTotal)check.reported={total:cat.reportedTotal,asOf:cat.asOf}
    return {...check,failedScans:0}
  }
  const prior=previous?.failedScans
  const failures=Number.isSafeInteger(prior) && prior>0 ? prior : 0
  const same=check.runId && check.runId===previous?.runId && failures
  const e=result.reason
  // Count missing first-page declarations independently of failed domain
  // scans. A replay of this Actions run cannot increment either count.
  const priorMissing=Number.isSafeInteger(previous?.missingReports) && previous.missingReports>0
    ? previous.missingReports : 0
  const missingReports=same && priorMissing ? priorMissing : Math.min(priorMissing+1,Number.MAX_SAFE_INTEGER)
  return {...check,failedScans:same?failures:Math.min(failures+1,Number.MAX_SAFE_INTEGER),
    problem:e?.drift?'total-drift':e?.problem||'unverified',
    ...(e?.shift?{shift:e.shift}:{}),
    ...(e?.tail?{tail:e.tail}:{}),
    ...(e?.reference?{reference:e.reference}:{}),
    ...(e?.reported?{reported:e.reported}:{missingReports}),
    ...(e?.drift?{drift:e.drift}:{})}
}
// The provider rounds offsets down to multiples of the requested limit.
// Only replace a short page or shifted pair between matching anchors.
async function rescan(opts,width=970,expectedTotal,expectedIdentities) {
  const alternate=width===970?990:970, guard=32, {wait=sleep,clock=Date.now}=opts
  const maxRepairs=2
  const walk=startWalk(opts,width)
  let total=expectedTotal
  const page=(offset,limit,settings=opts)=>get(catalog+'?limit='+limit+'&offset='+offset,settings,data=>{
    const p=data?.pagination
    if(p?.limit!==limit || p.offset!==offset || !Number.isSafeInteger(p.total) ||
       p.total<4000 || p.total>200000)
      changed('Bazaar invalid independent pagination at '+offset+' (width '+limit+')')
    if(offset===0)walk.reported??=p.total
    const expected=Math.max(0,Math.min(limit,p.total-offset))
    if(!Array.isArray(data.items))throw Error('Bazaar missing items at '+offset)
    if(total!=null && p.total!==total) {
      const drift={offset,limit,expected:total,observed:p.total}
      const message='Bazaar total changed at '+offset+' (width '+limit+', expected '+total+', got '+p.total+')'
      // Only a small, otherwise valid revision can restart a census. Never
      // retry this page in isolation or carry a repair into a new revision.
      if(Math.abs(p.total-total)>Math.min(50,Math.floor(total/1000)) ||
         data.items.length!==expected) changed(message)
      const driftRows=data.items.map(row=>listing(row,offset))
      const unique=new Set(driftRows.map(row=>row.url))
      if(unique.size!==data.items.length)changed('Bazaar repeated URL during drift at '+offset,duplicateProblem(driftRows))
      throw Object.assign(unstablePage(message),{restart:true,drift})
    }
    const missing=expected-data.items.length
    const interior=offset>0 && offset+limit<p.total
    const rows=data.items.map(item=>listing(item,offset))
    if(missing && new Set(rows.map(r=>r.url)).size!==rows.length)
      changed('Bazaar repeated URL on incomplete page at '+offset,duplicateProblem(rows))
    // A small end-of-directory discrepancy needs a second, complete URL census.
    // Never trim an overrun to the reported total, even on the last page.
    const small=expected>0 && Math.abs(missing)<=Math.min(50,Math.floor(p.total/1000))
    if(missing<0 || (missing && !interior && (!offset || !small))) {
      const error=unstablePage('Bazaar incomplete independent page at '+offset+' (expected '+expected+', got '+rows.length+')',
        small?'unstable-page':'unverified')
      // Record only counts from a well-formed last page. Never retain URLs,
      // treat the observed end as a total, or downgrade a large discrepancy.
      if(limit===970 && offset>0 && expected>0 && missing<0 && rows.length<=limit) {
        error.tail={offset,limit,total:p.total,expected,received:rows.length}
        // Keep the first well-formed response from this walk. Later probes
        // must never replace it in place with a different directory revision.
        error.restart=true
        // Ephemeral identities, never copied into catalogCheck or alerts.
        Object.defineProperty(error,'tailRows',{value:rows})
      }
      throw error
    }
    // Let get() retry this exact page first. Only well-formed short interior
    // responses qualify for a bounded repair, never a changed total or HTTP error.
    if(interior && missing)
      throw Object.assign(unstablePage('Bazaar incomplete independent page at '+offset,
        small?'unstable-page':'unverified'),{shortPage:{offset,rows}})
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
      const fatal=batch.find(a=>a.reason?.problem==='identity-change') ??
        batch.find(a=>a.status==='rejected' && !a.reason?.retryCatalog)
      if(fatal) throw fatal.reason
      const terminal=batch.find(a=>a.status==='rejected' && a.reason.tail)
      if(terminal) {
        if(gaps.length || batch.some(a=>a!==terminal && a.status==='rejected'))
          throw unstablePage('Bazaar incomplete interior and terminal pages','unverified')
        // Compare only rows from this walk. One identical record repeated
        // across a page boundary can explain a tiny net surplus. It does
        // not make the walk publishable as a verified provider snapshot.
        const error=terminal.reason
        const observed=first.concat(rows,...batch.filter(a=>a.status==='fulfilled').map(a=>a.value),error.tailRows)
        if(width===limit && start===limit && end===total)countRows(walk,observed)
        const seen=new Set()
        let repeatAt=0
        for(const [i,row] of observed.entries()){
          if(seen.has(row.url)){
            if(repeatAt || i%limit || row.id!==observed[i-1].id)
              throw unstablePage('Bazaar independent scan still contains repeated resources',duplicateProblem(observed))
            repeatAt=i
          }
          seen.add(row.url)
        }
        if(width===limit && start===limit && end===total && observed.length===error.tail.offset+error.tail.received &&
           seen.size>=total && seen.size-total<=referenceMargin(total)){
          error.reference={returned:observed.length,distinct:seen.size,repeatAt}
        } else if(repeatAt)throw unstablePage('Bazaar repeated boundary with unexplained surplus','repeated-url')
      }
      const invalid=batch.find(a=>a.status==='rejected' && !a.reason.shortPage && a.reason.problem==='unverified')
      if(invalid) throw invalid.reason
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
  opts.recordHead(total,first)
  const rows=first.concat(await range(width,total,width))
  const compare=comparison(), {matches}=compare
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
    walk.phase='anchors'; walk.offset=start
    const check=await range(base,end+guard,limit,settings)
    const lo=start-base,hi=end-base
    const left=rows.slice(start-guard,start), right=rows.slice(end,end+guard)
    const observed=partial??rows.slice(start,end)
    const identities=new Map([...left,...observed,...right].map(r=>[r.url,r.id]))
    if(check.some(r=>identities.has(r.url) && identities.get(r.url)!==r.id))
      changed('Bazaar listing identity changed at '+start,'identity-change')
    const before=check.slice(lo-guard,lo), after=check.slice(hi,hi+guard)
    if(!matches(before,left) || !matches(after,right)) {
      const shift=shiftedAnchors(check,lo,hi,left,right)
      const message='Bazaar anchors changed at '+start
      if(shift)throw Object.assign(unstablePage(message,'page-shift'),{shift:{offset:start,...shift}})
      changed(message,conflict([...before,...after],[...left,...right]))
    }
    const block=check.slice(lo,hi)
    if(partial) {
      // A missing item can occur anywhere. All observed records must still
      // appear in the same order with unchanged identity and terms.
      let n=0
      for(const row of block) if(compare.same(row,partial[n]))n++
      if(n!==partial.length) changed('Bazaar short page changed at '+start,
        block.some(r=>r.url===partial[n].url)?'identity-change':'url-change')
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
      throw unstablePage('Bazaar ambiguous shift at '+at,'unverified')
    await replace(start,end)
    repairs.push(at)
  }
  walk.phase='uniqueness'
  countRows(walk,rows)
  const urls=new Set(rows.map(r=>r.url))
  // Neither deduplicate a partial response nor union two different walks.
  if(urls.size!==rows.length)
    throw unstablePage('Bazaar independent scan still contains repeated resources',duplicateProblem(rows))
  const tail=Math.floor((total-1)/width)*width
  for(const [offset,expected] of [[0,first],[tail,rows.slice(tail)],[tail+width,[]]]) {
    const flag=offset===0?'headRechecked':offset===tail?'tailRechecked':'emptyNext'
    walk.phase=flag; walk.offset=offset
    const actual=await page(offset,width)
    walk[flag]=matches(actual,expected)
    if(!walk[flag])changed('Bazaar independent scan boundary changed at '+offset,conflict(actual,expected))
  }
  const missing=total-rows.length,sha256=urlDigest(urls)
  let confirmation
  walk.phase='comparison'
  if(opts.diagnostics && expectedIdentities)opts.diagnostics.difference=differences(expectedIdentities,urls)
  if(expectedIdentities && rows.some(r=>expectedIdentities.has(r.url) && expectedIdentities.get(r.url)!==r.id))
    changed('Bazaar independent identities differ','identity-change')
  if(missing && width===970) {
    const other=await rescan(opts,alternate,total,new Map(rows.map(r=>[r.url,r.id])))
    if(other.reportedTotal!==total || other.totalListings!==rows.length || other.walk.sha256!==sha256){
      if(opts.diagnostics)opts.diagnostics.failurePhase='url-sets'
      changed('Bazaar independent URL sets differ','url-change')
    }
    confirmation={limit:alternate,pages:other.walk.pages,sha256,returned:rows.length,total}
    if(other.walk.refilledPages) confirmation.refilledPages=other.walk.refilledPages
  }
  walk.phase=expectedIdentities?'confirmed':'verified'
  const hosts=new Map()
  for(const {host} of rows) hosts.set(host,(hosts.get(host)||0)+1)
  const [a,b=0]=[...hosts.values()].sort((a,b)=>b-a)
  return {asOf:new Date(clock()).toISOString(),uniqueProviders:hosts.size,totalListings:rows.length,
    reportedTotal:total,returnedListings:rows.length,unreturnedListings:missing,duplicateListings:0,
    walk:{pages:Math.ceil(total/width),limit:width,total,headRechecked:true,tailRechecked:true,
      distinctUrls:urls.size,sha256,repairs,alternate,guard,emptyNext:true,...(confirmation?{confirmation}:{}),
      ...compare.evidence(),...(refilledPages.length?{refilledPages}:{})},
    top2ListingSharePct:Math.round((a+b)/rows.length*100),
    note:'Coinbase x402 Bazaar. Only observed unique URLs and hosts are counted. Listings do not prove payments.'+
      (missing?' The API reports '+missing+' more listings than the directory returned.':'')}
}

// A moving directory can outgrow its cached total for minutes. Before
// a retry or to classify a final overrun, check the last page in isolation.
// These probes can never populate a snapshot.
async function waitForTail(opts,failure,maxProbes=3) {
  const {clock=Date.now,wait=sleep,deadline}=opts
  const {limit,offset}=failure.tail
  let last=failure, ids=failure.tailRows.map(r=>r.id), intact=true
  const identities=new Map(failure.tailRows.map(r=>[r.url,r.id]))
  const initial=ids.length
  if(opts.diagnostics)opts.diagnostics.walks.at(-1).phase='tail-probe'
  for(let n=1;n<=maxProbes;n++) {
    const probe=await get(catalog+'?limit='+limit+'&offset='+offset,opts,data=>{
      const p=data?.pagination
      if(p?.limit!==limit || p.offset!==offset || !Number.isSafeInteger(p.total) ||
          p.total<4000 || p.total>200000 || !Array.isArray(data.items) || data.items.length>limit)
        changed('Bazaar invalid tail probe at '+offset)
      const rows=data.items.map(item=>listing(item,offset))
      const urls=new Set(rows.map(r=>r.url))
      if(urls.size!==data.items.length)changed('Bazaar repeated URL in tail probe at '+offset,duplicateProblem(rows))
      const expected=p.total-offset
      // The boundary moved to another page, or the overrun cleared. Start
      // from zero, including all normal short-page and identity checks.
      if(expected<=0 || expected>=limit || data.items.length<=expected)return null
      // Even a one-row surplus can coincide with a real change in terms.
      // Do not let the normal small-overrun allowance suppress that signal.
      for(const row of rows) {
        if(identities.has(row.url) && identities.get(row.url)!==row.id)
          changed('Bazaar conflicting identity in tail probe at '+offset,'identity-change')
        identities.set(row.url,row.id)
      }
      return {tail:{offset,limit,total:p.total,expected,received:rows.length},ids:rows.map(r=>r.id)}
    },'Bazaar tail probe')
    if(!probe)return n
    const {tail}=probe
    // A longer tail alone proves nothing. Require every original identity and
    // every intermediate observation to remain an exact suffix in order.
    const delta=probe.ids.length-ids.length
    intact &&= tail.total===failure.tail.total && delta>=0 && ids.every((id,i)=>probe.ids[i+delta]===id)
    ids=probe.ids
    const excess=tail.received-tail.expected
    const severe=!intact || !pagingOnly(last) || excess>Math.min(50,Math.floor(tail.total/1000))
    last=Object.assign(unstablePage('Bazaar incomplete independent page at '+offset+
      ' (expected '+tail.expected+', got '+tail.received+')',severe?'unverified':'unstable-page'),{tail})
    // Leave at least a minute for a fresh scan within the original deadline.
    if(n===maxProbes || clock()+10000>deadline-60000) {
      // This evidence changes notification urgency only. A failed walk
      // cannot replace counts, verified time, URL digest or provider share.
      if(intact && failure.reference && ids.length-initial<=referenceMargin(tail.total)){
        last.problem='reference-drift'
        last.reference=failure.reference
        tail.matched=initial
      } else if(intact && initial>=32 && ids.length>initial && ids.length-initial<=32 &&
         excess<=Math.min(100,Math.floor(tail.total/500))) {
        last.problem='tail-shift'
        tail.matched=initial
      }
      throw last
    }
    await wait(10000)
  }
}

// One shared recovery budget, including drift in a confirmation or repair.
export async function collectCatalog(opts={}) {
  // Save what Coinbase actually declared on the most recent valid first page.
  // Never infer a new total from offset + length, or re-date a previous walk.
  let reported
  function recordHead(total,rows) {
    if(rows.length)
      reported={total,asOf:new Date((opts.clock??Date.now)()).toISOString()}
  }
  try {return await collectWithRecovery({...opts,recordHead})}
  catch(error) {
    if(error instanceof Error) {
      if(reported)error.reported=reported
      if(error instanceof SyntaxError || /^Bazaar (?:invalid |missing items )/.test(error.message))
        error.problem='invalid-format'
      else if(!error.problem && (unavailable(error) || error.name==='AbortError'))error.problem='unavailable'
      else if(!error.problem && /Bazaar (gap|incomplete page)/.test(error.message))error.problem='unverified'
      else if(!error.problem)error.problem='invalid-format'
    }
    throw error
  }
}

async function collectWithRecovery(opts) {
  const attempt={...opts,largeCatalog:false}
  const {wait=sleep,clock=Date.now}=opts
  try {return await scan(attempt)}
  catch(e) {
    if(!e.restart || e.problem==='identity-change') throw e
    await wait(2500)
    if(!attempt.largeCatalog) return scan(opts)
  }
  try {return await rescan(opts)}
  catch(e) {
    if(!e.retryCatalog || e.problem==='identity-change') throw e
    const delay=60000
    if(opts.deadline!=null && clock()+delay>=opts.deadline)throw e
    if(opts.diagnostics)opts.diagnostics.delayedRetryMs=delay
    await wait(delay)
    const recovery={...opts,deadline:Math.min(opts.deadline??Infinity,clock()+90000)}
    let result,probes
    try {
      if(e.tail)probes=await waitForTail(recovery,e)
      result=await rescan(recovery)
    } catch(retry) {
      // Only a successful census can clear an unresolved integrity failure.
      if(!pagingOnly(e) && pagingOnly(retry))throw e
      // Retain a large overrun even if the retry only timed out or found
      // a duplicate. Preserve the actual retry error for the run log.
      if(e.problem==='unverified' && (retry.problem==='repeated-url' || unavailable(retry))) {
        retry.problem='unverified'
        if(e.tail)retry.tail=e.tail
      }
      // Drift can clear before the retry, with the first small overrun
      // arriving on that final walk. Confirm only its tail, never start a
      // third census or promote these rows to a verified snapshot.
      if(retry.problem==='unstable-page' && retry.reference && clock()<recovery.deadline)
        await waitForTail(recovery,retry,1)
      throw retry
    }
    result.walk.delayedRetryMs=delay
    if(probes)result.walk.tailProbes=probes
    if(e.drift) result.walk.restartedAfterDrift=e.drift
    if(e.shift) result.walk.restartedAfterShift=e.shift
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
