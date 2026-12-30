import {agedReference,dated,reportedCatalog,validCatalog,validTotal} from '../../scripts/quality/catalog-health.mjs'

const HOUR=3600000
const grace=2*HOUR
const root='https://raw.githubusercontent.com/realdora/agenteconomy/'
const sites={
  dashboardFeed:'https://dashboard.agenteconomy.to/web-sources.json',
  dashboardPage:'https://dashboard.agenteconomy.to/agent-supply',
  webFeed:'https://agenteconomy.to/web-sources.json',
  stats:'https://agenteconomy.to/stats/how-many-services-accept-x402'
}
const names={build:'Dashboard 构建快照',dashboardFeed:'Dashboard 数据文件',
  dashboardPage:'Dashboard 服务目录',webFeed:'官网数据文件',stats:'官网统计页'}
export const validSHA=sha=>typeof sha==='string' && /^[a-f0-9]{40}$/.test(sha)
export const publicationId=id=>id.startsWith('publish.bazaar.')
const iso=ms=>new Date(ms).toISOString()

// The expected feed belongs to the build commit, never to a later main tip.
// Retain this small projection only. No raw HTML, response bodies or URLs.
export function view(web) {
  if(!web || web.error)return null
  const report=reportedCatalog(web), cat=web.x402Services
  if(!report || !validCatalog(cat) || !dated(cat.asOf))return {invalid:true}
  return {total:report.total,asOf:report.asOf,domains:cat.uniqueProviders,scanAt:cat.asOf,
    share:agedReference(web)?null:cat.top2ListingSharePct??cat.top2SharePct??null,
    retained:!!web.x402CatalogCheck?.missingReports}
}

const count=text=>text==null || !/^(?:\d{1,3}(?:,\d{3})+|\d+)$/.test(text.trim())
  ?null:Number(text.replaceAll(',',''))
const dateTag=str=>str?.match(/<time\b[^>]*\bdatetime="([^"]+)"/i)?.[1]
const label=stamp=>new Date(stamp).toLocaleDateString('en-US',{timeZone:'UTC',month:'long',day:'numeric',year:'numeric'})
// The dashboard can omit the year when the snapshot is from this year.
// Check what readers see as well as what the machine-readable tag says.
function boardDate(chunk,stamp) {
  const shown=chunk?.match(/<time\b[^>]*>([^<]+)<\/time>/i)?.[1]?.trim()
  const day=new Date(stamp).toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric'})
  const time=stamp.includes('T')?' · '+stamp.slice(11,16)+' UTC':''
  return shown===day+time || shown===day+', '+stamp.slice(0,4)+time
}
// Read only the visible rows. Hydration payloads, footers and JSON-LD can
// contain the correct figure even when readers still see a cached page.
export function readPage(html,stats=false) {
  if(typeof html!=='string')return null
  const page=html.replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<!--[\s\S]*?-->/g,'')
  const box=stats?page.match(/<div class="stat-lead">([\s\S]*?)<\/small>/)?.[1]:
    page.match(/<details[^>]*data-source="x402Services"[^>]*>([\s\S]*?)<\/details>/)?.[1]
  if(!box)return null
  const details=stats?page.match(/<table class="stat-facts">([\s\S]*?)<\/table>/)?.[1]??'':box
  const total=count(box.match(/<strong[^>]*>([^<]+)<\/strong>/)?.[1])
  const official=stats?page.match(/As of\s*(<time\b[^>]*>[^<]+<\/time>)/i)?.[1]:box.split('</summary>')[1]
  const scan=stats?details.match(/<caption[^>]*>([\s\S]*?)<\/caption>/)?.[1]:details.split('Domain scan')[1]
  const asOf=dateTag(official), scanAt=dateTag(scan)
  const domains=count((stats?details.match(/Provider domains<\/th>\s*<td>([^<]+)/):
    details.match(/<b>([^<]+)<\/b> provider domains/))?.[1])
  const pct=(stats?details.match(/Top two domains[^<]*share<\/th>\s*<td>([\d.]+)%/):
    details.match(/Top two domains[^<]*<b>([\d.]+)%/))?.[1]
  const share=pct===undefined?null:Number(pct)
  if(!validTotal(total) || !dated(asOf) || !validTotal(domains) ||
     (share!==null && (!Number.isFinite(share) || share<0 || share>100)))return {invalid:true}
  if(stats && (!official.includes(label(asOf)) || (dated(scanAt) && !scan.includes(label(scanAt)))))return {invalid:true}
  // A cached pre-upgrade Stats page may only have a day. It cannot certify
  // a new second-level observation. Recheck after the cache window instead.
  if(!dated(scanAt))return null
  if(!stats){
    const summary=box.split('</summary>')[0], day=dateTag(summary)
    if(!boardDate(official,asOf) || !boardDate(scan,scanAt) ||
       (day && (day!==asOf.slice(0,10) || !boardDate(summary,day))))return {invalid:true}
  }
  return {total,asOf,domains,scanAt,share,retained:/Last reported by Coinbase/i.test(box)}
}

async function probe(url,html,fetcher) {
  try {
    const response=await fetcher(url,{signal:AbortSignal.timeout(8000),
      headers:{'User-Agent':'AgentEconomyDataMonitor/1.0'}})
    if(!response.ok)return null
    return html?readPage(await response.text(),url===sites.stats):view(await response.json())
  }catch{return null}
}

export function buildTarget(event,previous) {
  if(event?.name!=='Update Dashboard' || event.conclusion!=='success' || !validSHA(event.headSha))
    return previous
  return {sha:event.headSha,runId:event.id,completedAt:event.completedAt,
    pending:previous?.pending??{}}
}

// Run these probes alongside the other monitor reads, never sequentially
// inside the Durable Object's existing critical section.
export async function inspectPublication(target,now,{fetcher=fetch,webFeed}={}) {
  if(!validSHA(target?.sha))throw Error('Missing build SHA')
  const [expected,...actual]=await Promise.all([
    target.expected??probe(root+target.sha+'/public/web-sources.json',false,fetcher),
    ...Object.entries(sites).map(([key,url])=>key==='webFeed' && webFeed
      ?webFeed.then(view):probe(url,key==='stats'||key==='dashboardPage',fetcher))
  ])
  const pending={},issues=[],readings={}
  const since=Date.parse(target.completedAt)
  function discrepancy(key,reason,immediate=false) {
    const prior=target.pending?.[key]
    const firstAt=prior?.firstAt??iso(Math.min(since,now))
    const urgent=immediate || prior?.urgent || now-Date.parse(firstAt)>=grace
    pending[key]={firstAt,reason,urgent}
    if(urgent)issues.push({id:'publish.bazaar.'+key,
      detail:names[key]+'与构建 '+target.sha.slice(0,7)+' 不一致。'+reason+
        '请检查发布版本和缓存。 https://github.com/realdora/agenteconomy/actions/runs/'+target.runId})
  }
  if(!expected || expected.invalid){
    discrepancy('build',expected?'构建输入缺少可信的总数或域名证据。':'无法读取本次构建输入。',!!expected)
    // An unavailable baseline cannot resolve a previously observed site error.
    for(const [key,item] of Object.entries(target.pending??{}))if(key!=='build')discrepancy(key,item.reason)
  }else{
    for(const [index,key] of Object.keys(sites).entries()){
      const got=readings[key]=actual[index]
      if(!got){discrepancy(key,'未能确认页面上的数值和观测时间。');continue}
      if(got.invalid){discrepancy(key,'已发布数字、时间或核验证据无效。',true);continue}
      const badTotal=got.total!==expected.total && got.asOf===expected.asOf
      const badDomains=got.domains!==expected.domains && got.scanAt===expected.scanAt
      const badShare=got.share!==expected.share && got.scanAt===expected.scanAt && got.asOf===expected.asOf
      if(badTotal || badDomains || badShare){
        const reason=badTotal?'同一时点总数应为 '+expected.total+'，实际为 '+got.total+'。':
          badDomains?'同一核验日域名应为 '+expected.domains+'，实际为 '+got.domains+'。':'域名占比与同一快照不符。'
        discrepancy(key,reason,true)
      }else if(got.asOf!==expected.asOf || got.scanAt!==expected.scanAt || got.retained!==expected.retained){
        discrepancy(key,'构建记录 '+expected.total+' 条（'+expected.asOf+'），域名 '+expected.domains+' 个（'+expected.scanAt+
          '）。页面 '+got.total+' 条（'+got.asOf+'），域名 '+got.domains+' 个（'+got.scanAt+'）。')
      }
    }
  }
  const waits=Object.values(pending).filter(p=>!p.urgent).map(p=>Date.parse(p.firstAt)+grace)
  return {issues,publication:{...target,checkedAt:iso(now),pending,readings,
    expected:expected && !expected.invalid?expected:undefined,recheckAt:waits.length?iso(Math.min(...waits)):null}}
}

// Completion gaps are diagnostic only. The existing job-level watchdog
// still owns its 30-hour alert. Only the official reading has a 24h deadline.
export function clocks(events,web,prior={},now=Date.now()) {
  const event=events?.['Update Web Sources']
  const completedAt=event?.completedAt??event?.at??prior.completedAt
  const delta=Date.parse(completedAt)-Date.parse(prior.completedAt)
  const c=web?.x402CatalogCheck
  const officialAt=web && !web.error?reportedCatalog(web)?.asOf:prior.officialAt
  const startedAt=event?.startedAt??c?.startedAt??prior.startedAt
  const checkRun=c?.runId??prior.checkRun
  // GitHub delays or skips scheduled slots. This is the nearest nominal
  // slot, not proof that GitHub queued or ran every preceding slot.
  const nominal=event?.trigger==='schedule' && dated(startedAt)
    ?iso(Math.floor(Date.parse(startedAt)/(6*HOUR))*6*HOUR):null
  const receipt=!event?.id || !checkRun?'unknown':String(event.id)===checkRun?'matched':'unmatched'
  return {completedAt,startedAt,nominal,checkRun,callbackRun:event?.id,receipt,
    gapMinutes:delta>0?Math.round(delta/60000):prior.gapMinutes,
    watch:now-Date.parse(completedAt)>=12*HOUR,
    checkedAt:c?.checkedAt??prior.checkedAt,officialAt,domainsAt:web?.x402Services?.asOf??prior.domainsAt,
    missedDeclarations:c?(c.missingReports??0):prior.missedDeclarations,
    failedScans:c?.failedScans??prior.failedScans,
    scanAttempt:c?.scan?.startedAt??c?.checkedAt??prior.scanAttempt,
    officialDue:dated(officialAt)?iso(Date.parse(officialAt)+24*HOUR):null}
}

// Only the earliest outstanding transition needs an alarm. No periodic
// polling and no data-collection trigger is added.
export function nextCheck(state,now) {
  const c=state.bazaarClock
  const times=[Date.parse(state.bazaarPublication?.recheckAt),Date.parse(c?.officialDue),
    Date.parse(c?.completedAt)+12*HOUR].filter(t=>t>now)
  return times.length?Math.min(...times):null
}
