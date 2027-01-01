// Run after node dashboard/build.mjs. Uses the same feed snapshots as the build.
import assert from 'node:assert/strict'
import {reportedCatalog} from '../scripts/quality/catalog-health.mjs'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { Script } from 'node:vm'

const local = f => new URL('./'+f, import.meta.url)
const read = f => readFileSync(local(f), 'utf8')
const supportScript = read('dist/assets/creator.js')
new Script(supportScript,{filename:'creator.js'})
const supportIntegrity = 'sha384-'+createHash('sha384').update(supportScript).digest('base64')
const institutional = read('dist/assets/coinbase-institutional-horizontal.svg')
assert.deepEqual([...institutional.matchAll(/<path fill="(#[0-9A-F]+)"/g)].map(m=>m[1]), ['#0052FF','#071422'])
const files = readdirSync(local('dist/')).filter(name=>name.endsWith('.html'))
assert.equal(files.length,15)
const EXPECTED_INTERNAL_NAV = [
  '/',
  '/agentic-commerce', '/standards-adoption', '/demand-developers', '/agent-supply',
  '/x402', '/tempo-mpp', '/masumi',
  '/virtuals-acp', '/erc-8004', '/olas', '/base-agentic', '/market',
  '/methodology', '/data-api',
]
const EXPECTED_PROTO_RING = ['x402', 'tempo-mpp', 'masumi', 'virtuals-acp', 'erc-8004', 'olas', 'base-agentic']
const pages = new Map(files.map(f=>[f==='index.html'?'/':'/'+f.slice(0,-5),read('dist/'+f)]))
const records = JSON.parse(read('dist/commerce-disclosures.json'))
const reviewed = JSON.parse(read('disclosures.json'))
assert.ok(records.length > 0)
assert.equal(records.length, reviewed.length)
assert.equal(new Set(records.map(e => e.id)).size, records.length)
for (const [i, record] of records.entries()) {
  const keys = ['id','company','date','type','value','label','period','title','fact','limit','url']
  assert.deepEqual(record, Object.fromEntries(keys.map(k => [k, reviewed[i][k]])))
  assert.ok(keys.every(k => typeof record[k] === 'string' && (k === 'value' || record[k].trim())))
  assert.equal(new URL(record.url).protocol, 'https:')
  assert.equal(new Date(record.date).toISOString().slice(0,10), record.date)
  assert.ok(pages.get('/agentic-commerce').includes(record.url))
}
for (const [url,html] of pages) {
  assert.doesNotMatch(html, /\bhighlight-first\b/, url+' should treat all summary metrics equally')
  assert.ok(html.includes('name="robots" content="noindex,follow"'),url)
  assert.ok(html.includes('rel="canonical" href="https://dashboard.agenteconomy.to'+url+'"'),url)
  const content = html.split('<body>')[1].split('<script>')[0]
  assert.doesNotMatch(content,/\b(NaN|undefined|Invalid Date)\b/,url)
  const nav = content.match(/<nav class="nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1] || ''
  const navAnchors = [...nav.matchAll(/<a ([^>]+)>(.*?)<\/a>/g)].map(([, attrs, label]) => ({
    href: attrs.match(/\bhref="([^"]+)"/)?.[1],
    current: /\baria-current="page"/.test(attrs),
    activeClass: /\bclass="on"/.test(attrs),
    label,
  }))
  assert.equal(navAnchors.length,pages.size + 2,url)
  for(const {label} of navAnchors) assert.match(label,/^<(img class="protocol-mark |svg class="icon")/,url)
  assert.match(content,/<div class="news-entries">\s*<button [^>]*class="support-pin" data-creator [^>]*aria-controls="creator">/,url)
  const press = content.match(/<section class="press"[\s\S]*?<\/section>/)?.[0] ?? ''
  const sources = [...press.matchAll(/<a class="cite-([a-z]+)" href="(https:\/\/[^"]+)" target="_blank" rel="noopener noreferrer"/g)]
  assert.deepEqual(sources.map(m=>m[1]),['coinbase','circle','rothschild','sygnum','fireblocks','weiss','defiant','insider','eco'],url)
  assert.equal(new Set(sources.map(m=>new URL(m[2]).hostname)).size,sources.length,url)
  const links = Object.fromEntries(sources.map(([,id,href])=>[id,href]))
  assert.equal(links.coinbase,'https://assets.ctfassets.net/k3n74unfin40/4DwPYtLxv44fhM53aaiYF2/4cfb0877b5e3506d76fb2132d4c67806/CB_CryptoMarketOutlook_2027.pdf#page=19',url)
  assert.equal(links.circle,'https://www.circle.com/executiveinsights/circle-2026-year-in-review',url)
  assert.match(press, /src="\/assets\/circle\.svg" alt="Circle"/,url)
  assert.equal(links.sygnum,'https://www.sygnum.com/wp-content/uploads/2026/11/Sygnum-Sygnal-Outlook-Report-2027-FINALS-2.pdf#page=20',url)
  assert.match(press, /src="\/assets\/coinbase-institutional-horizontal\.svg" alt="Coinbase Institutional" width="216" height="18"/, url)
  assert.equal(new URL(links.rothschild).hostname,'am.eu.rothschildandco.com',url)
  assert.match(press, /src="\/assets\/rothschild-am\.svg"/, url)
  const archive = press.match(/class="press-all" href="([^"]+)"/)?.[1]
  assert.ok(archive && new URL(archive).pathname==='/citations' && content.includes('href="'+archive+'"><strong>Who cites our data?</strong>'),url)
  const home = new URL('/', archive).href
  const logoLinks = [...content.matchAll(/<a class="logo" href="([^"]+)"/g)]
  assert.deepEqual(logoLinks.map(m=>m[1]), [home,home], url+' sidebar and mobile logos must open the website')
  assert.deepEqual(navAnchors.map(a=>a.href), [
    ...EXPECTED_INTERNAL_NAV,
    new URL('/research', home).href,
    new URL('/reports', home).href,
  ], url+' sidebar must list all 15 internal and 2 external destinations once in order')
  const activeNav = navAnchors.filter(a => a.current || a.activeClass)
  assert.equal(activeNav.length, 1, url+' sidebar must mark exactly one active item')
  assert.equal(activeNav[0].href, url, url+' aria-current must match current page path')
  assert.ok(activeNav[0].current && activeNav[0].activeClass, url+' active link must carry both class="on" and aria-current="page"')
  const protoIdx = EXPECTED_PROTO_RING.indexOf(url.slice(1))
  if (protoIdx !== -1) {
    const prevSlug = EXPECTED_PROTO_RING[(protoIdx + EXPECTED_PROTO_RING.length - 1) % EXPECTED_PROTO_RING.length]
    const nextSlug = EXPECTED_PROTO_RING[(protoIdx + 1) % EXPECTED_PROTO_RING.length]
    const pnHrefs = [...(content.match(/<div class="pn">([\s\S]*?)<\/div>/)?.[1] || '').matchAll(/href="([^"]+)"/g)].map(m => m[1])
    assert.deepEqual(pnHrefs, ['/' + prevSlug, '/' + nextSlug], url+' protocol prev/next must follow sidebar ring order')
  }
  assert.match(nav, /<a href="\/"[^>]*>[^<]*?(?:<[^>]+>)*Overview<\/a>/, url+' Overview must stay on the dashboard')
  assert.equal((content.match(/<dialog id="creator"/g)||[]).length,1,url)
  assert.ok(html.includes('<script src="/assets/creator.js" integrity="'+supportIntegrity+'"></script>'),url)
  assert.equal((content.match(/aria-current="page"/g)||[]).length,1,url)
  for(const [,path] of content.matchAll(/href="(\/[^"]*|#[^"]*)"/g)){
    const [page,fragment]=path.split('#')
    if(page.endsWith('.json')){ assert.ok(existsSync(local('dist'+page)),page);continue }
    const target=pages.get(page||url)
    assert.ok(target,url+' links to missing page '+page)
    if(fragment)assert.ok(target.includes('id="'+fragment+'"'),url+' links to missing section '+path)
  }
  for(const [,asset] of html.matchAll(/(?:srcset="|src="|href="|url\(["']?)(\/(?:fonts|assets)\/[^"')\s]+)/g)) {
    assert.ok(existsSync(local('dist'+asset)),asset)
  }
  for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Script(script,{filename:url})
}
const overview=pages.get('/')
const trends = [...overview.matchAll(/<div class="trend">([\s\S]*?)<\/div>/g)]
assert.equal(trends.length,7)
for (const [,trend] of trends) {
  assert.doesNotMatch(trend,/<(?:polyline|path)\b/)
  if (!trend) continue // A protocol with no observations has no last period.
  assert.equal((trend.match(/<rect class="bar-(?:value|zero|missing)"/g)||[]).length,28)
  assert.match(trend,/<small>(?:\d+\/)?28 (?:days|weeks)<\/small>/)
}
const totals=[...overview.matchAll(/data-total="(\d+)"/g)].map(m=>Number(m[1]))
assert.equal(totals.length,7)
assert.equal(totals.reduce((a,b)=>a+b,0),Number(overview.match(/id="bignum" data-v="(\d+)"/)[1]))
for(const key of ['data','web-sources','monthly-reports','tempo-data','coverage-extensions']){
  if(existsSync(local('data/'+key+'.json'))) assert.equal(read('dist/'+key+'.json'),read('data/'+key+'.json'), key)
}
console.log('Verified '+pages.size+' pages, internal links, assets, scripts, protocol totals and feed copies.')
const audit=JSON.parse(read('dist/source-registry.json'))
const feed=JSON.parse(read('data/data.json'))
const web=JSON.parse(read('data/web-sources.json'))
assert.deepEqual(audit.errors,[])
const tempoPage=pages.get('/tempo-mpp')
const tempoRow=audit.sources.find(s=>s.id==='tempoMpp')
if (tempoRow.publication==='withheld') {
  assert.ok(tempoPage.includes('awaiting dual scan'))
  assert.ok(!tempoPage.includes('data-figure="tempo"'))
} else {
  assert.equal(tempoRow.coverage.version,'stream-and-reserve-v1')
  assert.ok(tempoPage.includes('TIP20ChannelReserve'))
  assert.ok(tempoPage.includes('data-figure="tempo"'))
}
// A home tab and its source must expose the same verified window, including gaps.
for (const [slug,figure] of Object.entries({x402:'activity','erc-8004':'erc8004','virtuals-acp':'acp-v2','tempo-mpp':'tempo'})) {
  const panel=overview.split('id="reading-'+slug+'"')[1]?.split('class="more"')[0]
  assert.ok(panel && overview.includes('aria-controls="reading-'+slug+'"'))
  const series=html=>html.split('data-figure="'+figure+'"')[1]?.match(/data-series="([^"]+)"/)?.[1]
  assert.equal(series(panel),series(pages.get('/'+slug)),slug)
  if (slug==='virtuals-acp')assert.equal(!!series(panel),!!audit.acp)
  if (slug==='tempo-mpp')assert.equal(!!series(panel),tempoRow.publication!=='withheld')
}
const supply=pages.get('/agent-supply')
for(const id of ['virtuals','virtualsRegistrations','solanaAgents','agentSupply','smithery']){
  const row=supply.split('data-source="'+id+'"')[1]?.split('</details>')[0]
  const source=audit.sources.find(s=>s.id===id)
  assert.ok(row,id)
  if(source?.publication==='withheld'||!source)assert.ok(row.includes('<strong>—</strong>'),id)
  if(source?.publication==='historical')assert.ok(row.includes('Historical'),id)
  if(Number.isFinite(Date.parse(source?.asOf)))assert.ok(row.includes('datetime="'+source.asOf.slice(0,10)+'"'),id)
}
const catalog=supply.split('data-source="x402Services"')[1].split('</details>')[0]
const summary=catalog.split('</summary>')[0]
const declared=reportedCatalog(web)
assert.ok(summary.includes('Service listings'))
assert.ok(summary.includes('<strong>'+(declared?declared.total.toLocaleString('en-US'):'—')+'</strong>'))
assert.equal((catalog.match(/<strong>/g)||[]).length,1)
if(declared){
  assert.ok(catalog.includes(web.x402CatalogCheck?.missingReports?'Last reported by Coinbase':'Reported by Coinbase'))
  assert.ok(summary.includes('datetime="'+declared.asOf.slice(0,10)+'"'))
  assert.ok(catalog.includes('datetime="'+declared.asOf+'"'))
  assert.doesNotMatch(summary,/Delayed|Unavailable/)
} else assert.ok(summary.includes('Unavailable'))
if(catalog.includes('provider domains'))assert.ok(catalog.includes('datetime="'+web.x402Services.asOf+'"'))
if(audit.registryChangeBlocked){
  assert.ok(overview.includes('7D change under review'))
  assert.ok(pages.get('/erc-8004').includes('seven-day change is withheld'))
}
for (const q of Object.values(feed.meta.queries)) {
  assert.ok(audit.sources.some(s=>s.executionId===q.executionId && s.source==='Dune '+q.queryId))
}
if (!audit.mcp) {
  assert.ok(pages.get('/agent-supply').includes('pagination unverified'))
  assert.ok(overview.includes('Registry count pending pagination check'))
}
const acpRow=overview.split('data-name="Virtuals ACP"')[1].split('</a>')[0]
assert.ok(acpRow.includes('legacy memos</small>'))
// Shared snapshot scripts include every chart title, even when a feed is withheld.
const virtualsHTML=pages.get('/virtuals-acp').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
const acpCharts=virtualsHTML.match(/<article\b[^>]*\bid="acp-v2"[^>]*>/g) ?? []
assert.equal(acpCharts.length,audit.acp ? 1 : 0,'ACP V2 chart must match the verified window')
assert.equal(virtualsHTML.includes('data-figure="acp-v2"'),!!audit.acp)
assert.equal(virtualsHTML.includes('<h2>ACP V2 completions per day</h2>'),!!audit.acp)
assert.ok(virtualsHTML.includes('data-figure="acp-legacy"'),'Keep legacy memo activity separate')
const verified28=audit.acp?.daily.length===28 ? audit.acp.daily.reduce((sum,row)=>sum+row.completed,0) : null
assert.ok(virtualsHTML.includes('Completed jobs · 28D</div><div class="v">'+
  (Number.isSafeInteger(verified28)?verified28.toLocaleString('en-US'):'—')+'</div>'))
if(audit.sources.find(s=>s.id==='virtualsAggregates').publication==='historical'){
  assert.ok(virtualsHTML.includes('Historical snapshot · '+web.virtuals.aggregates.asOf.slice(0,10)))
  assert.ok(!virtualsHTML.includes('class="l">Gross agentic value'))
}
if(audit.registryReview?.differences.length) {
  const history=pages.get('/erc-8004').split('<details class="registry-review">')[1].split('</details>')[0]
  assert.ok(history.includes(audit.registryReview.extra.toLocaleString('en-US')))
  for(const row of audit.registryReview.differences)assert.ok(history.includes('>'+row.day+'</th>'))
}
if(audit.acp) {
  const jobsTab=overview.split('id="tab-virtuals-acp"')[1].split('</button>')[0]
  assert.ok(jobsTab.includes('<strong>'+audit.acp.completed.toLocaleString('en-US')+'</strong>'))
  assert.ok(jobsTab.includes('Completed jobs · 7D'))
  assert.equal(audit.acp.daily.slice(-7).reduce((sum,r)=>sum+r.completed,0),audit.acp.completed)
  assert.ok(acpRow.includes('<title>'+audit.acp.to+' · '+audit.acp.daily.at(-1).completed.toLocaleString('en-US')+'</title>'))
} else {
  assert.ok(!acpRow.includes('<rect class="bar-'))
  assert.ok(virtualsHTML.includes('Window unverified'))
}
for (const row of feed.erc8004Registry.daily.filter(r=>r.day>=feed.erc8004Registry.asOf.slice(0,10))) {
  assert.ok(!pages.get('/erc-8004').includes('&quot;l&quot;:&quot;'+row.day+'&quot;'))
}
if(audit.host) assert.ok(pages.get('/erc-8004').includes(audit.host.largestRegistered.toLocaleString('en-US')+' of '+audit.host.total.toLocaleString('en-US')))
assert.equal(audit.sources.find(s=>s.id==='agentTokens').asOf,web.agentTokens.asOf)
console.log('Verified source registry, daily cutoffs, MCP and extension publication states.')
const auditPanel=pages.get('/x402').split('id="counting">')[1]?.split('</details>')[0]
assert(auditPanel?.includes('69 successful transactions') && auditPanel.includes('other 67 transactions'))
assert.equal(auditPanel.match(/https:\/\/basescan.org\/tx\/0x[a-f0-9]{64}/g)?.length,2)

assert.equal(audit.sources.find(s=>s.id==='x402Daily').registryVersion,
  feed.x402.dailyCoverage?.registryVersion || feed.x402.coverage.registryVersion)
const payaiScopes=['x402Daily','x402Cumulative','x402Chains'].map(id=>audit.sources.find(s=>s.id===id).payaiSolana)
assert.equal(pages.get('/x402').includes('PayAI Solana coverage incomplete'),payaiScopes.some(s=>s.status!=='included'))
if (feed.x402.dailyCoverage) {
  assert.ok(pages.get('/x402').includes('additional Base senders'))
  const from=feed.x402.dailyCoverage.expandedCoverageFrom
  if(feed.x402.daily.slice(-14)[0].day<from && feed.x402.daily.at(-1).day>=from)
    assert.ok(overview.includes('Coverage changed'))
}
if (feed.x402.tokenSplit?.usdcSharePct===100 && feed.x402.tokenSplit.totalVol==null)
  assert.ok(pages.get('/x402').includes('≈100%'))

for(const [url,html] of pages){
  const body=html.split('<body>')[1].split('<script>')[0]
  assert.equal((body.match(/class="capture"/g)||[]).length,(body.match(/class="chartv"/g)||[]).length)
  assert.ok(body.includes('class="theme-switch"')&&body.includes('data-open="suggest"'),url)
  const suggest=body.match(/<dialog id="suggest"[\s\S]*?<\/dialog>/)?.[0]
  assert.ok(suggest && !suggest.includes('github.com') && suggest.includes('<form method="dialog"'),url)
  for(const key of ['source','url','email','notes'])assert.ok(suggest.includes('name="'+key+'"'),url)
  assert.deepEqual([...suggest.matchAll(/<input [^>]*name="([^"]+)"[^>]*\brequired\b/g)].map(m=>m[1]),['source'],url)
  assert.ok(body.includes('href="#submit-source"') && body.indexOf('class="support-pin"')<body.indexOf('<strong>Submit a source</strong>'),url)
  assert.ok(body.indexOf('class="export"')>body.indexOf('<footer'),url)
  assert.ok(body.indexOf('class="support-pin"')<body.indexOf('<strong>Agentic commerce</strong>'),url)
}
const news=pages.get('/agentic-commerce')
assert.ok(news.includes('Cloudflare Radar') && news.includes('data-company="Visa"'))
for(const e of JSON.parse(read('disclosures.json'))){
  assert.ok(news.includes('datetime="'+e.date+'"')&&news.includes(e.url.replaceAll('&','&amp;')))
  assert.equal(new URL(e.url).protocol,'https:')
}
