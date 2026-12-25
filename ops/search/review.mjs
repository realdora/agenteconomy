// Private Search Console report. No submission methods or repository writes.
import {pathToFileURL} from 'node:url'
const origin = 'https://agenteconomy.to'
const site = 'sc-domain:agenteconomy.to'
const endpoint = 'https://www.googleapis.com/webmasters/v3/sites/' + encodeURIComponent(site)
const release = '2026-12-20'
const focus = ['/citations','/learn/agent-transactions','/research/ucp-adoption']
const shift = (date, n) => new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
const pacific = now => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'}).format(now)
const dayNo = date => (Date.parse(date)-Date.parse(release))/86400000
export function milestone(date) {
  const d = dayNo(date)
  return [7,14,28].includes(d) ? d : null
}
export function periods(date, lastFinal) {
  if (!lastFinal || lastFinal >= date) throw Error('Missing final search date')
  const n = Math.min(28,dayNo(lastFinal))
  if (n <= 0) return {baseline:[shift(lastFinal,-6),lastFinal],current:null}
  // Match weekdays. Exclude the release date and all partial days.
  const start = shift(release,1)
  const before = shift(start,-7*Math.ceil((n+1)/7))
  return {baseline:[before,shift(before,n-1)],current:[start,shift(start,n-1)]}
}
export function sitemap(xml) {
  const urls = Array.from(xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g), m=>m[1]===origin ? origin+'/' : m[1])
  if (!urls.length || urls.length>150 || new Set(urls).size!==urls.length ||
      !urls.includes(origin+'/') || urls.some(u=>{
        const parsed = new URL(u)
        return parsed.origin!==origin || u!==origin+parsed.pathname
      })) throw Error('Unexpected public sitemap scope')
  return urls
}
export function summary(rows) {
  let clicks=0, impressions=0, position=0
  for (const r of rows) {
    if (!Number.isSafeInteger(r.clicks) || r.clicks<0 || !Number.isSafeInteger(r.impressions) ||
        r.impressions<=0 || !Number.isFinite(r.position)) throw Error('Invalid search metrics')
    clicks+=r.clicks
    impressions+=r.impressions
    position+=r.position*r.impressions
  }
  if (!impressions) return null
  return {clicks,impressions,ctr:clicks/impressions,position:position/impressions}
}
export function byPage(rows) {
  const only = path => summary(rows.filter(r=>r.keys[0]===origin+path))
  const stats = rows.filter(r=>r.keys[0].startsWith(origin+'/stats/'))
  return {'/':only('/'),'/stats/*':summary(stats),'/stats/x402-transactions':only('/stats/x402-transactions'),
    '/learn/*':summary(rows.filter(r=>r.keys[0].startsWith(origin+'/learn/'))),
    ...Object.fromEntries(focus.map(path=>[path,only(path)]))}
}
export function inspectIndex(url, info) {
  if (!info?.verdict) throw Error('Missing inspection verdict')
  const other = info.googleCanonical && info.googleCanonical!==url
  return {path:new URL(url).pathname, indexed:info.verdict==='PASS'&&!other,
    status:info.coverageState || info.verdict, otherCanonical:other?info.googleCanonical:null,
    crawled:info.lastCrawlTime || null}
}
export async function collect(token, {now=new Date(),request=fetch}={}) {
  if (!token) throw Error('Missing read-only token')
  const date = pacific(now)
  async function google(url,body) {
    const response = await request(url,{signal:AbortSignal.timeout(25000),redirect:'error',
      headers:{authorization:'Bearer '+token,'content-type':'application/json'},
      ...(body?{method:'POST',body:JSON.stringify(body)}:{})})
    if (!response.ok) throw Error('Search Console HTTP '+response.status)
    return response.json()
  }
  const response = await request(origin+'/sitemap.xml',{redirect:'error',signal:AbortSignal.timeout(20000)})
  if (!response.ok) throw Error('Sitemap unavailable')
  const urls = sitemap(await response.text())
  const missing = focus.filter(p=>!urls.includes(origin+p))
  async function traffic([startDate,endDate], dimensions) {
    const result = await google(endpoint+'/searchAnalytics/query',
      {startDate,endDate,dimensions,type:'web',dataState:'final',rowLimit:25000})
    const rows = result.rows || []
    if (!Array.isArray(rows) || rows.length===25000) throw Error('Incomplete Search Analytics results')
    return rows
  }
  const dates = await traffic([shift(date,-40),shift(date,-1)],['date'])
  const lastFinal = dates.map(r=>r.keys[0]).sort().at(-1)
  const windows = periods(date,lastFinal)
  async function measure(range) {
    if (!range) return null
    // Property totals are queried separately. Page totals count multiple results on a SERP.
    const all = await traffic(range,[])
    const pages = await traffic(range,['page'])
    return {range,site:summary(all),pages:byPage(pages)}
  }
  const baseline = await measure(windows.baseline)
  const current = await measure(windows.current)
  const index = []
  const pending = urls.values()
  async function worker() {
    for (const url of pending) {
      const r = await google('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect',
        {inspectionUrl:url,siteUrl:site,languageCode:'en-US'})
      index.push(inspectIndex(url,r.inspectionResult?.indexStatusResult))
    }
  }
  await Promise.all([worker(),worker(),worker()])
  index.sort((a,b)=>a.path.localeCompare(b.path))
  return {date,day:milestone(date),lastFinal,baseline,current,index,missing}
}
const format = r=>r ? [r.clicks,r.impressions,(r.ctr*100).toFixed(2)+'%',r.position.toFixed(1)].join(' / ') : '暂无记录'
export function report(data) {
  const {date,day,lastFinal,index,missing,baseline,current}=data
  const lines=['AgentEconomy · Google 搜索复查 · '+date+(day?' · 第 '+day+' 天':''),
    '站点地图中已收录且未发现规范地址冲突 '+index.filter(r=>r.indexed).length+' / '+index.length,
    ...missing.map(p=>p+' 未在站点地图中找到'),
    ...index.filter(r=>!r.indexed||focus.includes(r.path)).map(r=>r.path+' · '+r.status+
      (r.otherCanonical?' → '+r.otherCanonical:'')),
    '', '仅使用 Google 已定稿的网页搜索数据，最近有记录的日期为 '+lastFinal+'（美国太平洋时间）。',
    '依次为点击 / 曝光 / 点击率 / 平均排名。页面按网址统计，不能相加当作站点总数。']
  for (const [label,part] of [['对照期',baseline],['提交后',current]]) {
    if (!part) {lines.push('提交后尚无已定稿数据。');continue}
    lines.push('',label+' '+part.range.join(' — '),'全站 '+format(part.site))
    for (const [path,metrics] of Object.entries(part.pages)) lines.push(path+' '+format(metrics))
  }
  if (current?.site && baseline.site) lines.push('','全站点击率变化 '+((current.site.ctr-baseline.site.ctr)*100).toFixed(2)+' 个百分点。')
  return lines.join('\n')
}
export async function run(env=process.env,now=new Date(),request=fetch) {
  const day = milestone(pacific(now))
  if (env.GITHUB_EVENT_NAME==='schedule' && !day) return
  if (env.GITHUB_REPOSITORY!=='realdora/agenteconomy' || env.GITHUB_REF!=='refs/heads/main' ||
      !['schedule','workflow_dispatch'].includes(env.GITHUB_EVENT_NAME)) throw Error('Unexpected workflow')
  if (!env.GSC_ACCESS_TOKEN) throw Error('Missing read-only token')
  const access = await request(endpoint,{headers:{authorization:'Bearer '+env.GSC_ACCESS_TOKEN},redirect:'error',signal:AbortSignal.timeout(15000)})
  if (!access.ok || (await access.json()).permissionLevel!=='siteRestrictedUser')
    throw Error('Restricted site access required')
  const data = await collect(env.GSC_ACCESS_TOKEN,{now,request})
  if (env.GITHUB_EVENT_NAME!=='schedule') return
  if (!env.REVIEW_FROM || !env.REVIEW_TO || !env.RESEND_KEY) throw Error('Missing mail configuration')
  const result = await request('https://api.resend.com/emails',{method:'POST',redirect:'error',
    headers:{authorization:'Bearer '+env.RESEND_KEY,'content-type':'application/json',
      'Idempotency-Key':'agent-search-'+release+'-day-'+day},
    body:JSON.stringify({from:env.REVIEW_FROM,to:[env.REVIEW_TO],subject:'AgentEconomy · Google 搜索复查 · 第 '+day+' 天',text:report(data)}),
    signal:AbortSignal.timeout(20000)})
  if (!result.ok || !(await result.json()).id) throw Error('Search review mail not confirmed')
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  if (process.argv[2]==='--due') console.log(milestone(pacific(new Date()))?'yes':'no')
  else await run().catch(()=>{
    console.error('Search review did not complete. Check the restricted identity, Search Console and mail settings.')
    process.exitCode=1
  })
}
