import {radarIssues} from '../commerce/radar-state.mjs'
import {acpWindow} from '../coverage/acp.mjs'
import {x402ContractIssues} from '../dune/x402-contract.mjs'
import {addDays, hostWeek, rollupSources} from '../coverage/lib.mjs'

const counts = xs => xs.every(n=>Number.isSafeInteger(n) && n>=0)
const sum = (rows,key)=>rows.reduce((n,r)=>n+r[key],0)
const day = t => String(t).slice(0,10)
const valid = t => /^\d{4}-\d\d-\d\d$/.test(t) && Number.isFinite(Date.parse(t)) && addDays(t,0)===t
export function complete(rows,asOf,today,key='day') {
  if(!valid(day(asOf))) throw Error('Missing observation date')
  return rows.filter(r=>r[key]<day(asOf) && r[key]<today)
}

export function inspect(d,w,e,tempo,today) {
  const issues=[], errors=x402ContractIssues(d).map(r=>r.id)
  if(w.agentTokens.basket.length!==4 || sum(w.agentTokens.basket,'mcap')!==w.agentTokens.basketMcap) errors.push('Token basket mismatch')
  if(!w.devAdoption.components.length || sum(w.devAdoption.components,'weeklyAvg4w')!==w.devAdoption.totalWeeklyAvg4w) errors.push('Package sum mismatch')
  for(const key of radarIssues(w.standardsAdoption,Date.parse(today))) issues.push('Radar review: '+key)
  // A retired directory cannot invalidate an independent official registry walk.
  const smithery=w.agentSupply.smitheryMcpServers
  const smitheryDate=w.agentSupply.smitheryAsOf || w.agentSupply.asOf
  const historical=Number.isSafeInteger(smithery) && smithery>0 && valid(day(smitheryDate))
  if(w.x402Services.uniqueProviders>w.x402Services.totalListings) errors.push('Bazaar totals inconsistent')
  const cat=w.x402Services
  if(cat.reportedTotal!==undefined || cat.unreturnedListings!==undefined) {
    const duplicates=cat.duplicateListings??0, returned=cat.returnedListings??cat.totalListings
    const scan=cat.walk, second=scan?.confirmation
    const confirmedGap=duplicates===0 && cat.unreturnedListings>0 &&
      cat.unreturnedListings<=Math.min(50,Math.floor(cat.reportedTotal/1000)) &&
      scan?.limit===970 && second?.limit===990 && second.pages===Math.ceil(cat.reportedTotal/990) &&
      scan.tailRechecked===true && scan.emptyNext===true && second.returned===returned &&
      second.total===cat.reportedTotal && second.sha256===scan.sha256 && scan.distinctUrls===returned
    if(!counts([cat.reportedTotal,cat.totalListings,cat.uniqueProviders,cat.unreturnedListings,duplicates,returned]) ||
        !cat.uniqueProviders || (duplicates+cat.unreturnedListings>1 && !confirmedGap) ||
        (duplicates && !(Number.isSafeInteger(cat.duplicateOffset) && cat.duplicateOffset>0 &&
          cat.duplicateOffset<returned && cat.duplicateOffset%1000===0)) ||
        cat.reportedTotal!==returned+cat.unreturnedListings || returned!==cat.totalListings+duplicates)
      errors.push('Invalid Bazaar page reconciliation')
  }
  function check(rows,key,field,name) {
    if(!rows?.length || rows.some((r,i)=>!valid(r[key]) || (i && rows[i-1][key]>=r[key]) || !counts([r[field]])))
      errors.push(name+' invalid, unordered or duplicate observations')
  }
  for(const [key,field] of Object.entries({x402:'txs',baseAgentic:'total',erc8004Registry:'agents',virtualsAcp:'memos',tempoMpp:'events'}))
    check(d[key].daily,'day',field,key)
  check(d.olas.weekly,'week','txs','Olas')
  check(w.masumi.weekly,'week','txs','Masumi')
  check(w.inferenceDemand.days,'date','tokens','OpenRouter')
  if(sum(d.x402.monthly,'txs')!==d.x402.totalTxs) errors.push('x402 cumulative vs monthly mismatch')
  if(Object.values(d.tempoMpp.byType).reduce((a,b)=>a+b,0)!==d.tempoMpp.totalEvents) errors.push('Tempo event breakdown mismatch')
  if(sum(d.baseAgentic.daily,'total')!==d.baseAgentic.totalTxs || d.baseAgentic.daily.some(r=>r.consumer+r.infrastructure!==r.total)) errors.push('Base category mismatch')
  const x = complete(d.x402.daily,d.meta.queries.x402Daily.executedAt,today)
  const last = x.at(-1)
  let shares=[]
  for(const date of new Set([last?.day,...d.x402.recentFacilitators.map(r=>r.day)])){
    const total=x.find(r=>r.day===date)?.txs
    const rows=d.x402.recentFacilitators.filter(r=>r.day===date)
    if(!total || sum(rows,'txs')!==total || !counts(rows.map(r=>r.txs)) ||
      new Set(rows.map(r=>r.project)).size!==rows.length) issues.push('Facilitator detail mismatch '+date)
    else if(date===last.day) shares=rows.map(r=>({label:r.project,count:r.txs,value:+(100*r.txs/total).toFixed(2)})).sort((a,b)=>b.value-a.value)
  }
  const walk=w.agentSupply.walk
  const mcp=walk?.exhausted===true && walk.count===w.agentSupply.officialMcpServers &&
    counts([walk.pages,walk.count]) && walk.pages>0 && walk.count>0 && walk.count<=walk.pages*100 &&
    /^[a-f0-9]{64}$/.test(walk.sha256)
  if(!mcp) issues.push('MCP cursor exhaustion unverified')
  for(const k of w.staleSections||[]) {
    if(k==='virtuals' && w.virtuals?.staleParts?.length) {
      issues.push('Virtuals last confirmed values shown for '+w.virtuals.staleParts.join(', '))
    } else issues.push(k+' failed on last refresh')
  }
  const reg=complete(d.erc8004Registry.daily,d.erc8004Registry.asOf,today)
  const a=e?.acpV2, h=e?.erc8004Sources
  const ready=(key,v)=>v && valid(v.asOf) && e.runs?.[key]?.ok && e.runs[key].window?.end===v.asOf &&
    v.asOf<today && v.asOf>=addDays(today,-3)
  let acp=null, host=null
  if(ready('acpV2',a)) acp=acpWindow(a,e.runs.acpV2)
  if(acp && acp.daily.length<28) issues.push('ACP v2 trend has unverified days')
  if(!acp) issues.push('ACP v2 seven-day coverage unverified')
  if(ready('erc8004Sources',h) && Array.isArray(h.daily) && Array.isArray(h.recentRows) && h.reconcile?.mismatches?.length===0){
    const rows=h.recentRows.filter(r=>r.day>=addDays(h.asOf,-6) && r.day<=h.asOf)
    const daily=rollupSources(rows,{registry:h.registry})
    const overlap=daily.filter(r=>reg.some(t=>t.day===r.day))
    if(overlap.length && overlap.every(r=>reg.find(t=>t.day===r.day).agents===r.total) &&
      daily.every(r=>valid(r.day) && h.daily.find(t=>t.day===r.day)?.total===r.total) &&
      counts(rows.map(r=>r.registered))) host=hostWeek(rows,h.registry,h.asOf)
  }
  if(!host?.largestSource){host=null;issues.push('ERC-8004 host window unverified')}
  const sources=[]
  const add=(id,source,metric,limitation,check,asOf,ttl=54)=>{
    const age=(Date.parse(today)-Date.parse(asOf))/36e5
    const status=!Number.isFinite(age)||age < -24 || age>ttl ? 'review' : 'within window'
    if(status==='review') issues.push(id+' observation time outside window')
    const run=e?.runs?.[id] || d.meta.queries[id]
    const reference=run?.queryId?'https://dune.com/queries/'+run.queryId:
      id==='acpV2'?'scripts/dune/acp-v2-jobs-window.sql':
      id==='erc8004Sources'?'scripts/dune/erc8004-sources-window.sql':
      id==='tempoMpp'?'scripts/index-tempo.mjs':'scripts/fetch-web-sources.js'
    const part=({virtuals:'launches',virtualsRegistrations:'registrations',virtualsAggregates:'aggregates'})[id]
    const fallback=part && Array.isArray(w.virtuals?.staleParts)
      ? w.virtuals.staleParts.includes(part) : (w.staleSections||[]).includes(part?'virtuals':id)
    const withheld=id==='agentSupply'&&!mcp || id==='acpV2'&&!acp || id==='erc8004Sources'&&!host
    sources.push({id,source,metric,limitation,check,reference,executionId:run?.executionId,asOf,ttlHours:ttl,
      freshness:status, publication:withheld?'withheld':fallback?'previous snapshot':'snapshot'})
  }
  for(const [id,metric,limit,check,ttl] of [
    ['x402Cumulative','Transfer transactions / USD','Distinct hashes per day and facilitator. Coverage changed Sep 16','Monthly sum'],
    ['x402Daily','Daily activity','Successful EVM transactions and Solana transfer rows','Facilitator sum'],
    ['x402Chains','Top chains','Address activity, separate universe','Registry membership',192],
    ['x402TokenSplit','Base USDC volume share','30 days, priced Base transfers','Bounded percentage',192],
    ['virtualsAcp','Legacy Base memos','Multiple per task','V2 separate'],
    ['erc8004Registry','Registration events','Not unique identities','Host query overlap',96],
    ['baseAgentic','Base ecosystem transactions','Curated, potential overlap','Category sum'],
    ['olas','Olas transactions','Not task deliveries','Complete weeks',216]
  ]){
    const q=d.meta.queries[id]
    add(id,'Dune '+q.queryId,metric,limit,check,q.executedAt,ttl)
  }
  add('acpV2','Dune · ACP V2 logs','Job events','EVM only, no cohort rate','Chain-day uniqueness',a?.asOf,72)
  add('erc8004Sources','Dune · Registered logs','URI host share','Small groups pooled, not ownership','Seven-day rollup',h?.asOf,72)
  add('tempoMpp','Tempo RPC','Channel events','Off-chain vouchers excluded','Type sum',tempo?.updatedAt)
  for(const [id,src,metric,limit,check,ttl] of [
    ['agentTokens','CoinGecko','Four-token market cap','Curated subset','Basket sum'],
    ['x402Services','Coinbase Bazaar','Distinct hosts',cat.duplicateListings?'Repeated page boundary counted once':cat.unreturnedListings?'Unreturned listings excluded':'Listings, not paid services','Page boundaries'],
    ['agentSupply','MCP Registry','Latest listings','All statuses','Terminal cursor'],

    ['devAdoption','npm + PyPI','Weekly downloads','Not unique developers','Package basket'],
    ['masumi','Koios','Escrow transactions','Not completed sales','Weekly sum'],
    ['solanaAgents','Solana RPC','Registry accounts','Upper bound','Registry sum'],
    ['standardsAdoption','Cloudflare Radar','Domain detections','Differing denominators','Scan date',240],
    ['inferenceDemand','OpenRouter','Model tokens','Includes non-agent traffic','Daily sum']
  ]) add(id,src,metric,limit,check,id==='standardsAdoption'?w[id]?.meta?.date:w[id]?.asOf,ttl)
  if(historical) sources.push({
    id:'smithery',source:'Smithery',metric:'Historical server listings',limitation:'Archived separately from MCP',
    check:'Last recorded count',reference:'https://www.smithery.ai/future',asOf:smitheryDate,
    freshness:'historical',publication:'historical',ttlHours:null
  })
  add('virtuals','Virtuals API','Launched agents','Base, Solana and Ethereum','Chain totals',w.virtuals?.launchedAsOf || w.virtuals?.asOf)
  add('virtualsRegistrations','Virtuals ACP API','Registered agents','Platform scope','Reported total',w.virtuals?.acpAsOf || w.virtuals?.asOf)
  add('virtualsAggregates','Virtuals ACP API','Sum of per-agent jobs','May count both parties','Page count',w.virtuals?.aggregates?.asOf,72)
  const catalogSource=sources.find(r=>r.id==='x402Services')
  if(catalogSource.publication==='previous snapshot') catalogSource.freshness='review'
  if(cat.walk!=null){
    const c=cat.walk
    if(!counts([c.limit,c.pages,c.total,c.distinctUrls]) || c.limit<20 || c.limit>1000 || c.limit%10 ||
       c.total!==cat.reportedTotal || c.total>200000 || c.pages!==Math.ceil(c.total/c.limit) ||
       c.distinctUrls<cat.uniqueProviders || c.distinctUrls>cat.totalListings ||
       c.headRechecked!==true || !/^[0-9a-f]{64}$/.test(c.sha256) ||
       (cat.duplicateListings && (c.limit!==1000 || ![90,110,130,170,190].includes(c.crossWidth) || !(cat.duplicateOffset%c.crossWidth))))
      errors.push('Bazaar catalog evidence inconsistent')
    catalogSource.check='Listing identities, URL digest, page widths, totals and first-page recheck'
    catalogSource.walk=c
  }
  const dailySource=sources.find(s=>s.id==='x402Daily')
  dailySource.registryVersion=d.x402.dailyCoverage?.registryVersion || d.x402.coverage?.registryVersion
  if(d.x402.dailyCoverage) {
    dailySource.coverage=d.x402.dailyCoverage
    dailySource.limitation+=' · additional Base and Solana senders from '+d.x402.dailyCoverage.expandedCoverageFrom
    if(d.x402.dailyCoverage.celoFrom) dailySource.limitation+=' · Celo signer from '+d.x402.dailyCoverage.celoFrom
  }
  const split=d.x402.tokenSplit
  if(split && [0,100].includes(split.usdcSharePct) && split.totalVol==null)
    issues.push('Legacy USDC share rounded at source, exact share unverified')
  if(!(Number.isFinite(d.x402.tokenSplit?.usdcSharePct) && d.x402.tokenSplit?.usdcSharePct>=0 && d.x402.tokenSplit?.usdcSharePct<=100)) issues.push('Token share unavailable')
  if(sum(w.inferenceDemand.days,'tokens')!==w.inferenceDemand.totalTokens) errors.push('Inference sum mismatch')
  if(sum(w.solanaAgents?.registries||[],'accounts')!==w.solanaAgents?.totalAccounts) issues.push('Solana registry mismatch')
  if(sum(w.masumi.weekly,'txs')!==w.masumi.totalTxs) issues.push('Masumi week totals differ')
  if(w.inferenceDemand.days.some((r,i,rows)=>i && addDays(rows[i-1].date,1)!==r.date)) issues.push('OpenRouter days missing')
  if(!valid(d.x402.coverage?.reviewedAt) || d.x402.coverage.reviewedAt<addDays(today,-30)) issues.push('x402 facilitator coverage review overdue')
  return {sources,issues,errors,acp,host,shares,mcp}
}
