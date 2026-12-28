import {metricNote,registryNote,gaps} from './quality-note.mjs'
import {registryReview} from '../scripts/quality/registry-review.mjs'
import {usableTotals} from '../scripts/quality/virtuals-history.mjs'
import { publishFigures } from './figures.mjs'
import { displayTokenShare } from '../scripts/dune/x402-contract.mjs'
import {blocksRegistryChange,registryHistory,requireReviewedHistory} from '../scripts/dune/registry-history.mjs'
// Agent Economy dashboard · static multi-page build
import {tempoDays} from '../scripts/quality/tempo.mjs'
import {inspect, complete} from '../scripts/quality/sources.mjs'
import { page, icon } from './ui.mjs'
import { commercePage, breakdown, commerceFeed, radarCredit } from './commerce.mjs'
import { overviewPage } from './overview.mjs'
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, existsSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const ROOT = dirname(fileURLToPath(import.meta.url))
const DATA = join(ROOT, 'data')
const DIST = join(ROOT, 'dist')
const d = JSON.parse(readFileSync(join(DATA, 'data.json'), 'utf8'))
const w = JSON.parse(readFileSync(join(DATA, 'web-sources.json'), 'utf8'))
mkdirSync(join(DIST, 'assets'), {recursive:true})
mkdirSync(join(DIST, 'fonts'), { recursive: true })

const todayUTC = new Date().toISOString().slice(0, 10)
const fmt = n => Number(n).toLocaleString('en-US')
const compact = n => n >= 1e12 ? (n / 1e12).toFixed(2) + 'T' : n >= 1e9 ? (n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(Math.round(n))
// The feeds carry third-party strings (CoinGecko symbols, Dune facilitator/chain
// names, registry labels) and this static builder has no framework auto-escaping —
// every feed-derived string must pass through esc() before landing in HTML.
const esc = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const optional = file => existsSync(join(DATA,file)) ? JSON.parse(readFileSync(join(DATA,file),'utf8')) : null
const tempo=optional('tempo-data.json')
const extensions=optional('coverage-extensions.json')
const quality=inspect(d,w,extensions,tempo,todayUTC)
const registryNotes=[]
if(extensions?.erc8004Sources){
  try{
    const frozen=JSON.parse(readFileSync(join(ROOT,'../scripts/dune/baselines.json'))).erc8004Registry
    const history=registryHistory(frozen,d.erc8004Registry,extensions.erc8004Sources,todayUTC)
    quality.registryHistory=history
    const latest=complete(d.erc8004Registry.daily,d.erc8004Registry.asOf,todayUTC).at(-1)?.day
    quality.registryChangeBlocked=blocksRegistryChange(history,latest) || extensions.runs?.erc8004Sources?.ok!==true
    requireReviewedHistory(history)
    quality.registryReview=registryReview(extensions.erc8004Sources,history)
  }catch{
    quality.registryChangeBlocked=true
    quality.host=null
    quality.sources.find(row=>row.id==='erc8004Sources').publication='withheld'
    registryNotes.push('The card-host comparison is under review. Registration counts come from the registry alone.')
    quality.issues.push('ERC-8004 · '+registryNotes[0])
  }
}
if(!extensions?.erc8004Sources) quality.registryChangeBlocked=true
if(quality.registryChangeBlocked){
  quality.sources.find(row=>row.id==='erc8004Registry').limitation+=' · 7D comparison under review'
  registryNotes.push('The seven-day change is withheld until both weeks can be verified.')
}
const tD=tempoDays(d.tempoMpp,tempo||{updatedAt:d.updatedAt},todayUTC,quality.issues)
const tempoSource=quality.sources.find(row=>row.id==='tempoMpp')
if (tD.length) {
  tempoSource.coverage=tempo.coverage
} else {
  tempoSource.publication='withheld'
  tempoSource.limitation='Daily coverage pending verification of both contracts. Totals reflect the last indexed snapshot.'
}
if (quality.errors.length) throw Error(quality.errors.join('; '))
for(const issue of quality.issues) console.warn('::warning::'+issue)
const {acp,host,shares,mcp}=quality
writeFileSync(join(DIST,'source-registry.json'), JSON.stringify({auditDay:todayUTC,...quality},null,2))
const dates=new Map([
  [d.erc8004Registry.daily,d.erc8004Registry.asOf],[d.baseAgentic.daily,d.baseAgentic.asOf],
  [d.virtualsAcp.daily,d.virtualsAcp.asOf]
])
const closed = rows => complete(rows,dates.get(rows),todayUTC)
const infDays=complete(w.inferenceDemand.days,w.inferenceDemand.asOf,todayUTC,'date').slice(-30)
const mcpText=mcp?fmt(w.agentSupply.officialMcpServers):'—'
const observation=id=>quality.sources.find(s=>s.id===id)
const shortDay=date=>new Date(date+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
let noteSeq=0
function qualityFlag(note){
  if(!note)return ''
  const id='quality-'+(++noteSeq)
  const {label,date,body}=note
  const when=date?shortDay(date):''
  return `<button type="button" class="quality-flag" popovertarget="${id}" title="${esc(body)}">${esc(label)}${date?'<span> · '+esc(when)+'</span>':''}</button>
    <div class="quality-detail" id="${id}" popover="auto" role="dialog" aria-labelledby="${id}-title">
      <button type="button" aria-label="Close data note" popovertarget="${id}" popovertargetaction="hide">×</button>
      <strong id="${id}-title">${esc(label)}</strong>
      <p>${esc(body)}</p>${date?'<small>Last verified · '+esc(date)+' UTC</small>':''}
    </div>`
}
const noteFor=id=>metricNote(observation(id),w)
const supplyDate=id=>{
  const source=observation(id)
  if(!source?.asOf || !/^\d{4}-\d{2}-\d{2}/.test(source.asOf)) return 'Unavailable'
  const historical=source.publication==='historical'
  const old=source.publication==='previous snapshot' || source.freshness==='review'
  return (historical?'Historical · ':old?'Last good · ':'As of ')+source.asOf.slice(0,10)
}
const supplyMeta=id=>{
  const flag=noteFor(id)
  return flag?{flag}:{f:supplyDate(id)}
}
const virtuals=w.virtuals || {}
const totals=usableTotals(virtuals.aggregates)?virtuals.aggregates:null
const totalsCurrent=totals && observation('virtualsAggregates').publication==='snapshot' &&
  observation('virtualsAggregates').freshness==='within window'
const pageDate={'x402':d.x402.asOf,'erc-8004':d.erc8004Registry.asOf,'virtuals-acp':acp?.to||d.virtualsAcp.asOf,
 'base-agentic':d.baseAgentic.asOf,'olas':d.olas.asOf,'tempo-mpp':tempo?.updatedAt,'masumi':w.masumi.asOf,
 'agentic-commerce':w.standardsAdoption.meta.date, market:w.agentTokens.asOf,'standards-adoption':w.standardsAdoption.meta.date,'agent-supply':w.agentSupply.asOf,
 'demand-developers':w.inferenceDemand.asOf}

// ── nav ──────────────────────────────────────────────────────────────────────
const NAV = [
  { group: null, items: [['index', 'Overview']] },
  { group: 'Measured on-chain', items: [['x402', 'x402'], ['olas', 'Olas'], ['virtuals-acp', 'Virtuals ACP'], ['erc-8004', 'ERC-8004'], ['tempo-mpp', 'Tempo MPP'], ['base-agentic', 'Base agentic'], ['masumi', 'Masumi']] },
  { group: 'Sourced off-chain', items: [['agentic-commerce','Agentic commerce'], ['market', 'Market'], ['agent-supply', 'Agent supply'], ['standards-adoption', 'Standards adoption'], ['demand-developers', 'Demand & developers']] },
  { group: 'About the data', items: [['methodology', 'Methodology'], ['data-api', 'Data API']] },
]

// Vercel Web Analytics for a no-framework static site — the queue shim plus the
// deferred loader, per Vercel's plain-HTML instructions. Both the script and its
// /_vercel/insights/view beacon are same-origin, so the enforced CSP below
// covers them with 'self' and needs no extra origin.
//
// The path is the documented /_vercel/insights/script.js rather than the
// obfuscated per-project path the @vercel/analytics package emits: that hash is
// project-scoped (the apex's 404s here) and nothing in a static build can derive
// this project's. The tradeoff is that ad blockers recognise this path — the
// same blockers already drop the GA tag above, so the counts move together.
const VERCEL_ANALYTICS = `<script>(function(){try{if(localStorage.getItem('ae.analytics.disabled')==='1')return}catch(e){}window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};var s=document.createElement('script');s.defer=true;s.src='/_vercel/insights/script.js';document.head.appendChild(s)})()</script>`
const GOOGLE_ANALYTICS = `<script>(function(){try{if(localStorage.getItem('ae.analytics.disabled')==='1')return}catch(e){}window.dataLayer=window.dataLayer||[];window.gtag=function(){window.dataLayer.push(arguments)};window.aeTrack=function(name,params){try{if(localStorage.getItem('ae.analytics.disabled')==='1')return}catch(e){}window.gtag('event',name,params)};gtag('js',new Date());gtag('config','G-S6D2WTWRGZ',{cookie_domain:'.agenteconomy.to'});var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id=G-S6D2WTWRGZ';document.head.appendChild(s);document.addEventListener('click',function(e){if(!e.isTrusted||!(e.target instanceof Element))return;var a=e.target.closest('a[href]');if(!a)return;var u=new URL(a.href,location.href);if(['agenteconomy.to','dashboard.agenteconomy.to'].includes(u.hostname)&&['/data.json','/web-sources.json','/monthly-reports.json'].includes(u.pathname))window.aeTrack('data_access_click',{page_type:'dashboard',format:'json',destination_type:u.pathname==='/monthly-reports.json'?'report_snapshot':'live_feed'})},true)})()</script>`

const stamp = date => new Date(date).toLocaleString('en-US', {month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
const shell = (slug, title, content) => page(slug,title,content,NAV,GOOGLE_ANALYTICS+VERCEL_ANALYTICS,
  stamp(pageDate[slug]||d.updatedAt),
  IDX.find(item=>item.slug===slug)?.role)
// ── builders ─────────────────────────────────────────────────────────────────
// Preserve UTC spacing even in sparse feeds. Only verified observations may be zero.
function calendar(rows,key,n) {
  if(!rows.length) return []
  const end=Date.parse(rows.at(-1).day)
  const values=new Map(rows.map(r=>[r.day,r[key]]))
  return Array.from({length:n},(_,i)=>{
    const l=new Date(end-(n-1-i)*86400000).toISOString().slice(0,10)
    return {l,v:values.get(l)??null}
  })
}
let chartSeq = 0
function chartBox(title, sub, series, {unit='compact',unit2,ranges,fields,def,line=false,stack=null}={}) {
  const id = 'ch' + (++chartSeq)
  const button = (key,v,label,on,name) => `<button type="button" class="pill${on?' on':''}" data-${key}="${v}" aria-pressed="${on}" aria-controls="${id}"${name?' aria-label="'+name+'" title="'+name+'"':''}>${label}</button>`
  const group = buttons => `<div class="pills" data-for="${id}">${buttons.join('')}</div>`
  // A range control must actually change the window. Keep the shortest complete window above the series length.
  const span = series.length && ranges?.[0]?.endsWith('D')
    ? 1 + (Date.parse(series.at(-1).l)-Date.parse(series[0].l))/86400000
    : series.length
  const available=ranges?.filter((range,i)=>!i||range==='ALL'||parseInt(ranges[i-1])<span)
  const selected=available?.includes(def)?def:available?.at(-1)||'ALL'
  const byDay=ranges?.some(r=>r.endsWith('D')) && !stack
  const dated=series.length>1 && series.every(r=>/^\d{4}-\d\d-\d\d$/.test(r.l))
  const figure = publishFigures(DIST,{title,data:series,stack,config:{unit,unit2,subtitle:sub},ranges,fields,byDay})
  return `<article class="chart card"${figure?' id="'+figure+'"':''}>
  <div class="chart-top"><h2>${title}</h2><div class="controls">
    ${fields?group(fields.map((f,i)=>button('field',f.field,f.label,!i))):''}
    ${byDay?'<select class="grain" aria-label="Group observations"><option>Daily</option><option>Weekly</option><option>Monthly</option></select>':''}
    ${available?.length>1?group(available.map(r=>button('range',r,r,r===selected))):''}
    ${dated?`<button class="date-choice" title="Date range" aria-label="Date range" aria-haspopup="dialog" aria-controls="dates" aria-pressed="false">${icon('calendar',15)}</button>`:''}
    ${stack?group([button('scale','count','#',true,'Counts'),button('scale','share','%',false,'Share')]):group(['line','bars'].map((type,i)=>button('style',type,icon(type,15),i===Number(!line),i?'Bar chart':'Line chart')))}
  </div></div>
  ${sub ? `<div class="chart-sub">${sub}</div>` : ''}
  <div class="readout"><strong></strong><span></span><small></small></div>
  <div class="chartv" data-figure="${figure||''}" data-stack="${esc(JSON.stringify(stack))}" id="${id}" tabindex="0" role="group" aria-label="${title}. Use arrow keys to explore values." data-series="${esc(JSON.stringify(series))}" data-unit="${unit}" data-unit2="${unit2||'compact'}" data-default="${selected}" data-style="${line?'line':'bars'}"></div>
  <div class="chart-reading" hidden><span></span><strong></strong></div>
  ${stack?'<div class="stack-key"></div>':''}
  <div class="chart-bottom"><div class="chart-period"><span class="timeframe"></span><div class="gap-note" hidden>${qualityFlag(gaps)}</div></div><div class="chart-actions"><button type="button" class="reuse" aria-haspopup="dialog">${icon('code',16)} Embed &amp; cite</button><button class="capture">${icon('camera',16)} Snapshot</button></div></div>
  </article>`
}
const hbars = (rows, unit = fmt) => rows.map(r => {
  const max = Math.max(...rows.map(x => x.value))
  return `<div class="hbar"><div class="lbl">${esc(r.label)}${qualityFlag(r.flag)}</div><div class="track"><div class="fill" style="width:${max ? (r.value / max) * 100 : 0}%"></div></div><div class="val">${unit(r.value)}${r.note ? ` · ${esc(r.note)}` : ''}</div></div>`
}).join('')
const kpis = items => `<div class="kpis" style="--n:${items.length}">${items.map(k => `<div class="kpi"><div class="l">${esc(k.l)}</div><div class="v">${k.v}</div>${k.f ? `<div class="f">${esc(k.f)}</div>` : ''}${qualityFlag(k.flag)}</div>`).join('')}</div>`
const sec = (kick, h, inner, id) => `<div class="sec"${id ? ` id="${esc(id)}"` : ''}><div class="section-title"><h2>${h.replace(/\.$/, "")}</h2><span>${kick}</span></div>${inner}</div>`
const fnotes = list => `<div class="sec"><div class="fnote"><div class="fnote-h">Reading the data</div><ul>${list.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div>`
const PROTO_ORDER = ['x402', 'olas', 'virtuals-acp', 'erc-8004', 'tempo-mpp', 'base-agentic', 'masumi']
const PROTO_NAMES = { 'x402': 'x402', 'olas': 'Olas', 'virtuals-acp': 'Virtuals ACP', 'erc-8004': 'ERC-8004', 'tempo-mpp': 'Tempo MPP', 'base-agentic': 'Base agentic', 'masumi': 'Masumi' }
const prevNext = slug => { const i = PROTO_ORDER.indexOf(slug); const L = PROTO_ORDER.length; const p = PROTO_ORDER[(i + L - 1) % L], n = PROTO_ORDER[(i + 1) % L]; return `<div class="pn"><a href="/${p}">← ${PROTO_NAMES[p]}</a><a href="/${n}">${PROTO_NAMES[n]} →</a></div>` }

// ── overview ─────────────────────────────────────────────────────────────────
const totalEvents = d.x402.totalTxs + d.olas.totalTxs + d.virtualsAcp.totalMemos + d.erc8004Registry.totalAgents + d.baseAgentic.totalTxs + d.tempoMpp.totalEvents + w.masumi.totalTxs
const xDay = String(d.meta?.queries?.x402Daily?.executedAt || d.x402.asOf || '').slice(0,10)
const xDaily = d.x402.daily.filter(r => xDay && r.day < xDay && r.day < todayUTC)
const xTokenSplit = d.x402.tokenSplit || w.x402TokenSplit
const lastDay = xDaily.at(-1)
const perSec = lastDay.txs / 86400
const regC = closed(d.erc8004Registry.daily); const acpC = closed(d.virtualsAcp.daily)
// Masumi weekly series (present once the pipeline has backfilled it) — chart
// only complete weeks: a week is closed when its 7th day ends before the
// feed's own asOf day.
const masumiAsOfDay = String(w.masumi.asOf).slice(0, 10)
const masumiW = (w.masumi.weekly || []).filter(r => new Date(Date.parse(r.week) + 7 * 86400000).toISOString().slice(0, 10) <= masumiAsOfDay)
const IDX = [
  { slug: 'x402', role: 'How agents pay per request over the web — the busiest payment rail we track', ev: d.x402.totalTxs, unit: 'transfer transactions', extra: ` · $${compact(d.x402.totalVolume)} in transfers`, grain: '28 days', s: xDaily.slice(-28).map(r => r.txs) },
  { slug: 'olas', role: 'Agents that trade and predict on their own — this is their on-chain transaction trail', ev: d.olas.totalTxs, unit: 'agent transactions', grain: '28 weeks', s: d.olas.weekly.slice(-28).map(r => r.txs) },
  { slug: 'virtuals-acp', role: 'Daily ACP V2 completion events on EVM chains. All-time totals count legacy Base memos.', ev: d.virtualsAcp.totalMemos, unit: 'V2 completions', grain: '28 days', s: acp?.daily.map(r => r.completed) || [] },
  { slug: 'erc-8004', role: 'Where agents claim an on-chain identity — we count sign-ups, not activity', ev: d.erc8004Registry.totalAgents, unit: 'registration events', grain: '28 days', s: regC.slice(-28).map(r => r.agents) },
  { slug: 'tempo-mpp', role: 'Machine-to-machine payment channels on Tempo, the Stripe-backed chain', ev: d.tempoMpp.totalEvents, unit: tD.length?'channel events':'coverage under review', grain: '28 days', s: tD.slice(-28).map(r => r.events) },
  { slug: 'base-agentic', role: 'Curated Base ecosystem activity, potentially overlapping other series', ev: d.baseAgentic.totalTxs, unit: 'ecosystem transactions', grain: '28 days', s: closed(d.baseAgentic.daily).slice(-28).map(r => r.total) },
  { slug: 'masumi', role: 'Agent payments on Cardano, held in escrow until the work is done', ev: w.masumi.totalTxs, unit: 'escrow transactions', grain: masumiW.length ? '28 weeks' : 'totals', s: masumiW.length ? masumiW.slice(-28).map(r => r.txs) : null },
]
const OFFCHAIN = [
  { href: '/market', l: 'Agent token basket', v: '$' + compact(w.agentTokens.basketMcap), s: 'Combined market cap of FET, KITE, VIRTUAL and OLAS.', cta: 'Market →' },
  { href: '/agent-supply', l: 'MCP servers listed', v: mcpText, s: mcp?'Unique registry names across all statuses.':'Registry count pending pagination check.', cta: 'Agent supply →' },
  { href: '/standards-adoption', l: 'Domains shipping UCP', v: w.standardsAdoption.rows.some(r=>r.check==='ucp' && Number.isFinite(r.value))?compact(w.standardsAdoption.rows.find(r=>r.check==='ucp').value):'—', s: `Cloudflare Radar upper bound · week of ${w.standardsAdoption.meta.date.slice(5)}.`, cta: 'Standards →' },
  { href: '/demand-developers', l: `Inference · ${infDays.length} days`, v: compact(infDays.reduce((s2, r) => s2 + r.tokens, 0)) + ' tokens', s: 'Tokens processed by models on OpenRouter.', cta: 'Demand & devs →' },
]
const overview = overviewPage({ registryChangeBlocked:quality.registryChangeBlocked,d,w,acp,shares,totalEvents,perSec,lastDay,regC,tD,xDaily,masumiW,closed,IDX,OFFCHAIN,PROTO_NAMES,esc,compact,fmt,chartBox })
writeFileSync(join(DIST, 'index.html'), shell('index', 'Agent economy overview', overview))

// ── protocol pages ───────────────────────────────────────────────────────────
function protoPage(slug, { kpiItems, charts = [], split, noteList, history='' }) {
  const body = `
${kpis(kpiItems)}
${charts.map(c => c.html).join('')}
${split ? sec(split.kick || 'Split', split.h2, `<div class="card pad" id="distribution">${split.html}</div>`) : ''}
${fnotes(noteList)}
${history}
${prevNext(slug)}`
  writeFileSync(join(DIST, `${slug}.html`), shell(slug, PROTO_NAMES[slug], body))
}
// The historical examples stay separate from the rolling feeds.
const {example}=await import('../ops/audit/verification-20261212/flows.mjs')
const flowAudit = `<details class="flow-audit" id="counting">
  <summary>How we count x402 activity <span>Base audit · Dec 5–11, 2026</span></summary>
  <div>
    <p><b>Network activity</b>One Daydreams address sent ${example.activity} successful transactions in seven days, including one contract deployment and one zero-value self-transfer.</p>
    <p><b>USDC transfers</b>The other ${example.transfers} transactions each moved USDC between distinct addresses. A transfer alone cannot confirm a purchase.</p>
    <p><b>Gross volume</b>In a separate <a href="https://basescan.org/tx/${example.route.hash}">two-step transfer ↗</a>, 0.001 USDC entered an intermediary and 0.001 left. Summing both legs gives 0.002 USDC.</p>
  </div>
  <p>This historical sample is separate from the live charts. We do not report a market-wide net payment amount. <a href="https://basescan.org/tx/${example.mixed.hash}">See a mixed-token transaction ↗</a></p>
</details>`
const payaiStatuses=['x402Daily','x402Cumulative','x402Chains'].map(id=>observation(id).payaiSolana.status)
const payaiNotice=payaiStatuses.every(s=>s==='excluded')
  ? 'Daily, cumulative and chain figures include the legacy PayAI signer but exclude the Solana fee payer listed on Dec 28, 2026. Related signatures are not added to transfer counts.'
  : payaiStatuses.every(s=>s==='included') ? '' : 'PayAI Solana coverage is under review across the three queries.'
protoPage('x402', {
  kpiItems: [
    { l: 'Cumulative transactions', v: `<span class="cnt" data-v="${(d.x402.totalTxs / 1e6).toFixed(1)}" data-dec="1">${(d.x402.totalTxs / 1e6).toFixed(1)}</span>M`, f: fmt(d.x402.totalTxs) },
    { l: 'Gross transfer volume', v: '$' + compact(d.x402.totalVolume), f: '$' + fmt(d.x402.totalVolume) },
    { l: 'USDC share · 30d Base', v: esc(displayTokenShare(xTokenSplit)), f: displayTokenShare(xTokenSplit).startsWith('≈') ? 'rounded in source snapshot' : 'of priced transfer volume' },
    { l: 'Facilitators', v: esc(d.x402.facilitatorsTracked), f: 'community registry' },
    { l: 'Chains shown', v: d.x402.chains.length, f: 'Top tracked networks' },
  ],
  charts: [
    { kick: 'Daily', h2: 'Daily activity.', html: chartBox('Daily x402 activity', 'EVM transactions and Solana transfers'+(payaiNotice?' · PayAI Solana coverage incomplete':''), xDaily.slice(-60).map(r => ({ l: r.day, v: r.txs })), { ranges: ['7D', '30D', '60D'], def: '60D' }) },
    { html: breakdown(d.x402,chartBox) },
    { html: flowAudit },
    { kick: 'Monthly', h2: 'Monthly transactions and gross transfer volume.', html: chartBox('x402 by month', 'Monthly totals · current month in progress', d.x402.monthly.map(m => ({ l: m.month, v: m.txs, v2: m.vol })), { fields: [{ label: 'Transactions', field: 'v' }, { label: 'Gross volume ($)', field: 'v2' }], ranges: ['6M', 'ALL'], def: '6M', unit: 'compact', unit2: 'usd' }) },
  ],
  split: { kick: 'Distribution', h2: 'Facilitators and chains', html: `${shares.length?`<div class="chart-sub">Share of tracked activity · ${esc(lastDay.day)} UTC</div>${hbars(shares,v=>v<0.01?'&lt;0.01%':v+'%')}`:'<p>Daily breakdown unavailable</p>'}<div class="chart-sub" style="margin:18px 0 6px">Share of transfer transactions · cumulative · separate scope</div>${hbars(d.x402.protocols.map(p => ({ label: p.name, value: p.share })), v => v + '%')}<div class="chart-sub" style="margin:18px 0 6px">${d.x402.chainsAsOf && !String(d.x402.chainsSource || '').includes('snapshot') ? `Chain split · ${String(d.x402.chainsSource || '').includes('agenteconomy') ? 'Agent Economy / Dune' : 'public Dune query (@thechriscen)'} · as of ${new Date(d.x402.chainsAsOf).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}` : 'Chain split — snapshot · June 2026 · not yet live'}</div>${hbars(d.x402.chains.map(c => ({ label: c.name, value: c.txs })), compact)}<p class="chart-sub">Top 12 chains by observed activity of tracked facilitator addresses. Chain membership alone does not verify an x402 payment; this split has a different counting scope from the headline total.</p>` },
  noteList: [
    ...(payaiNotice?[payaiNotice]:[]),
    ...(d.x402.dailyCoverage ? ['From Dec 5, 2026, daily activity includes four additional Base senders (PayAI, DayDreams, Pieverse and Dexter) and one Solana signer (OpenFacilitator). Earlier days retain their original scope. Cumulative totals and chain counts are unchanged.'] :
      d.x402.coverage?.registryVersion==='2026-10-22-coinbase-base-v2' ? ['Coverage review · Dec 12, 2026. Some active Base and Solana addresses are absent from this registry. Shares apply only to the tracked set.'] : []),
    ...(d.x402.dailyCoverage?.celoFrom ? ['The Celo facilitator signer enters daily activity on '+d.x402.dailyCoverage.celoFrom+' UTC. Earlier daily totals exclude that signer.'] : []),
    'Daily activity counts successful EVM transactions from tracked addresses and individual Solana transfers signed by tracked facilitators. It can include tests and infrastructure activity.',
    'Cumulative counts use separate address lists and count distinct transfer transaction hashes per day and facilitator. USD volume sums priced transfer legs. Unpriced assets are excluded. Native transfers, including gas where indexed, can be included. One payment routed through an intermediary can appear more than once. Daily and cumulative shares have different denominators.',
    'The daily series cannot establish market-wide share or verified purchases.',
    xTokenSplit ? `USDC share uses priced Base transfers over 30 days. The window contains ${fmt(xTokenSplit.totalPayments)} transfer transactions.` : 'USDC transfer share unavailable.',
    'Source: Agent Economy-maintained Dune queries over tracked facilitator addresses (EVM + Solana), refreshed daily. We count each day from midnight to midnight in UTC and exclude the day still in progress.',
    ...(d.x402.coverage?.note ? [d.x402.coverage.note] : []),
  ],
})
const olasW = d.olas.weekly
const partialWeek = Date.parse(olasW.at(-1).week) + 7 * 86400000 > Date.parse(d.olas.asOf)
protoPage('olas', {
  kpiItems: [
    { l: 'Cumulative transactions', v: compact(d.olas.totalTxs), f: fmt(d.olas.totalTxs) },
    { l: 'Chains', v: d.olas.chains.length, f: 'Gnosis-led' },
    { l: 'Largest chain', v: esc(d.olas.chains[0].name), f: `${((d.olas.chains[0].txs / d.olas.totalTxs) * 100).toFixed(1)}% of total` },
    { l: `Weekly · week of ${olasW.at(-1).week.slice(5)}`, v: compact(olasW.at(-1).txs), f: fmt(olasW.at(-1).txs) + (partialWeek ? ' · partial week' : '') },
  ],
  charts: [{ kick: 'Weekly', h2: 'Weekly transactions.', html: chartBox('Olas transactions per week', partialWeek ? 'Weeks start Monday · latest week incomplete' : 'Weeks start Monday', olasW.slice(-52).map(r => ({ l: r.week, v: r.txs })), { ranges: ['8W', '26W'], def: '26W' }) }],
  split: { kick: 'Chains', h2: 'Chain distribution.', html: hbars(d.olas.chains.map(c => ({ label: c.name, value: c.txs })), compact) },
  noteList: ['Olas services run continuously — the tracked unit is autonomous-agent transaction activity, not payments.', 'Gnosis dominance is a property of the measured source; read the aggregate curve as mostly Gnosis.'],
})
const jobs28=acp?.daily.length===28 ? acp.daily.reduce((sum,row)=>sum+row.completed,0) : null
protoPage('virtuals-acp', {
  kpiItems: [
    { l: 'Completed jobs · 7D', v: acp?fmt(acp.completed):'—', f: acp?'EVM · through '+shortDay(acp.to):'Window unverified', flag:noteFor('acpV2') },
    { l: 'Completed jobs · 28D', v: Number.isSafeInteger(jobs28)?fmt(jobs28):'—',
      f: Number.isSafeInteger(jobs28)?'EVM · through '+shortDay(acp.to):'Window unverified' },
    { l: 'ACP registrations', v: virtuals.acpRegisteredAgents?fmt(virtuals.acpRegisteredAgents):'—', ...supplyMeta('virtualsRegistrations') },
    { l: 'Virtuals launched', v: virtuals.launchedAgents?fmt(virtuals.launchedAgents):'—', ...supplyMeta('virtuals') },
  ],
  charts: [
    ...(acp ? [{html:chartBox('ACP V2 completions per day','EVM · Job completion events · UTC',
      calendar(acp.daily,'completed',28),{ranges:['7D','28D'],def:'28D'})}] : []),
    ...(acp?[{html:sec('EVM · '+acp.from+' – '+acp.to,'ACP V2 job events',`<div class="card pad">${hbars(['created','funded','submitted','completed','rejected'].map(k=>({label:k,value:acp[k]})))}<p class="chart-sub">Base, Robinhood Chain and Arc. Counts track events during the window. Jobs can span windows. Solana is excluded.</p></div>`)}]:[]),{ kick: 'Daily', h2: 'Daily commerce memos.', html: chartBox('Legacy ACP memos per day', 'Base · Gray columns indicate days without a record', calendar(acpC,'memos',90), { ranges: ['7D', '30D', '60D', '90D'], def: '60D' }) }],
  split: null,
  noteList: [
    'Completed jobs count ACP V2 events on EVM chains. Registration and launch figures come from separate Virtuals directories.',
    `The legacy tracker recorded ${fmt(d.virtualsAcp.totalMemos)} memos. Each memo represents one step in a job. On ${acpC.at(-1).day}, ${fmt(acpC.at(-1).senders)} addresses sent ${fmt(acpC.at(-1).memos)} memos.`,
    ...(totals ? [`${totalsCurrent?'Directory totals':'Historical snapshot'} · ${totals.asOf.slice(0,10)} · $${fmt(totals.grossAgenticUsd)} in gross agentic value and ${fmt(totals.totalJobs)} jobs. ${totalsCurrent?'':'Some agents lack complete figures, so current totals are unavailable. '}A job may appear in both parties’ records.`] : [])
  ],
})
const review=quality.registryReview
const historyTable=review?.differences.length ? `<details class="registry-review">
  <summary>Historical differences · ${review.differences.length} days</summary>
  <p>Across ${fmt(review.comparedDays)} days compared through ${esc(review.through)}, the source breakdown counts ${fmt(review.extra)} more registrations than the registry. The published total still uses the registry alone.</p>
  <table><thead><tr><th scope="col">Date</th><th scope="col">Registry</th><th scope="col">Sources</th><th scope="col">Gap</th></tr></thead>
  <tbody>${review.differences.map(r=>`<tr><th scope="row">${esc(r.day)}</th><td>${fmt(r.published)}</td><td>${fmt(r.sources)}</td><td>+${fmt(r.sources-r.published)}</td></tr>`).join('')}</tbody></table>
</details>` : ''
protoPage('erc-8004', {
  history:historyTable,
  kpiItems: [
    { l: 'Registration events', v: compact(d.erc8004Registry.totalAgents), f: fmt(d.erc8004Registry.totalAgents), flag:registryNote(quality) },
    { l: 'Chains', v: d.erc8004Registry.chainsTracked, f: 'mainnets only' },
    { l: 'Largest chain', v: esc(d.erc8004Registry.chains[0].name), f: fmt(d.erc8004Registry.chains[0].agents) + ' registrations' },
    { l: `Daily · ${regC.at(-1).day.slice(5)}`, v: fmt(regC.at(-1).agents), f: 'latest complete day' },
  ],
  charts: [{ kick: 'Daily', h2: 'Daily registrations.', html: chartBox('ERC-8004 registrations per day', 'Registered events, testnets excluded', regC.slice(-90).map(r => ({ l: r.day, v: r.agents })), { ranges: ['7D', '30D', '60D', '90D'], def: '60D' }) }],
  split: { kick: 'Chains', h2: 'Registrations by chain.', html: `<p class="chart-sub">Top ${Math.min(10,d.erc8004Registry.chains.length)} shown · ${d.erc8004Registry.chainsTracked} mainnets in the registry total</p>` + (host?`<p class="chart-sub">${esc(host.from)} – ${esc(host.to)} · ${esc(host.largestSource)} hosted at least ${fmt(host.largestRegistered)} of ${fmt(host.total)} registration URIs (${(host.largestShare*100).toFixed(1)}%). Small groups are pooled. A shared host does not establish common ownership.</p>`:'') + hbars(d.erc8004Registry.chains.slice(0, 10).map(c => ({ label: c.name, value: c.agents })), compact) },
  noteList: ['Registration events count identities. A registered agent may be active, dormant or abandoned.', 'One campaign on a single chain can move the total quickly.', ...registryNotes],
})
const tempoWeek=tD.slice(-7)
const weekCount=key=>tempoWeek.reduce((n,r)=>n+(r.byType[key]||0),0)
const activeChannels=tempo?.coverage?.activeChannels7d
const weekMetrics=tempoWeek.length===7 && tempoWeek.at(-1).day===tempo.coverage.through &&
  Number.isSafeInteger(activeChannels) ? sec('Channels', 'Seven days through '+tempo.coverage.through, kpis([
    {l:'Channel events',v:fmt(tempoWeek.reduce((n,r)=>n+r.events,0)),f:'all event types'},
    {l:'Active channels',v:fmt(activeChannels),f:'distinct across seven days'},
    {l:'Top-ups',v:fmt(weekCount('TopUp')),f:'funds added'},
    {l:'Settlements',v:fmt(weekCount('Settled')),f:'on-chain settlements'}
  ])) : ''
const tempoNote=weekMetrics
  ? 'Active channels had at least one event during the week. A top-up funds a channel. One settlement can cover multiple uses.'
  : tempoWeek.length===7
  ? 'Seven days through '+tempoWeek.at(-1).day+' UTC · '+fmt(tempoWeek.reduce((n,r)=>n+r.events,0))+' channel events, including '+fmt(weekCount('TopUp'))+' top-ups and '+fmt(weekCount('Settled'))+' settlements.'
  : 'Daily activity is hidden until both channel contracts pass verification.'
protoPage('tempo-mpp', {
  kpiItems: [
    { l: 'Total events', v: fmt(d.tempoMpp.totalEvents), f: tD.length?'from block 9,764,000':'coverage under review' },
    { l: 'Unique payers', v: fmt(d.tempoMpp.uniquePayers), f: 'addresses' },
    { l: 'Unique payees', v: fmt(d.tempoMpp.uniquePayees), f: 'addresses' },
    { l: 'Daily · '+(tD.at(-1)?.day.slice(5)||'—'), v: tD.length?fmt(tD.at(-1).events):'—', f: tD.length?'complete UTC day':'awaiting dual scan' },
  ],
  charts: tD.length ? [{ kick: 'Daily', h2: 'Daily channel events.', html: chartBox('Tempo MPP events per day', 'UTC · A short mark means zero. Gray indicates no record.', calendar(tD,'events',90), { ranges: ['7D', '30D', '60D', '90D'], def: '60D' }) }, ...(weekMetrics?[{html:weekMetrics}]:[])] : [],
  split: { kick: 'Types', h2: 'Event type breakdown.', html: hbars(Object.entries(d.tempoMpp.byType || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: v })), fmt) },
  noteList: [tempoNote, ...(tD.length?[
    'The historical series now includes TempoStreamChannel and TIP20ChannelReserve. Previously published totals covered only the former.',
    'Totals include the scan head. Daily counts stop at the last complete UTC day. Each event counts once, with commitment metadata and off-chain vouchers excluded.'
  ]:[]), 'We count each address once per role across both contracts. Channel events do not measure purchases.'],
})
const bD = closed(d.baseAgentic.daily)
protoPage('base-agentic', {
  kpiItems: [
    { l: 'Tracked-window txs', v: compact(d.baseAgentic.totalTxs), f: fmt(d.baseAgentic.totalTxs) },
    { l: `Daily total · ${bD.at(-1).day.slice(5)}`, v: fmt(bD.at(-1).total), f: 'latest complete day' },
    { l: 'Consumer · same day', v: fmt(bD.at(-1).consumer), f: 'curated category' },
    { l: 'Infrastructure · same day', v: fmt(bD.at(-1).infrastructure), f: 'curated category' },
  ],
  charts: [{ kick: 'Daily', h2: 'Daily ecosystem activity.', html: chartBox('Base agentic transactions per day', 'Curated agent-related contracts', bD.slice(-90).map(r => ({ l: r.day, v: r.total })), { ranges: ['7D', '30D', '60D', '90D'], def: '60D' }) }],
  split: { kick: 'Categories', h2: 'Consumer vs infrastructure.', html: hbars([{ label: 'Consumer', value: bD.at(-1).consumer }, { label: 'Infrastructure', value: bD.at(-1).infrastructure }], fmt) },
  noteList: ['The index includes this curated contract set. Activity may overlap other series and does not establish that an agent initiated the transaction.'],
})
protoPage('masumi', {
  kpiItems: [
    { l: 'Escrow transactions', v: compact(w.masumi.totalTxs), f: fmt(w.masumi.totalTxs) },
    { l: 'Chain', v: 'Cardano', f: 'mainnet payment contract' },
    ...(masumiW.length ? [{ l: `Weekly · week of ${masumiW.at(-1).week.slice(5)}`, v: compact(masumiW.at(-1).txs), f: fmt(masumiW.at(-1).txs) }] : []),
    { l: 'As of', v: new Date(w.masumi.asOf).toISOString().slice(5, 10), f: 'latest observation', flag:noteFor('masumi') },
  ],
  charts: masumiW.length ? [{ kick: 'Weekly', h2: 'Weekly escrow activity.', html: chartBox('Masumi transactions per week', 'Weekly totals · week starting Monday', masumiW.slice(-52).map(r => ({ l: r.week, v: r.txs })), { ranges: ['8W', '26W'], def: '26W' }) }] : [],
  split: null,
  noteList: masumiW.length ? [
    'Transactions on the Masumi mainnet payment (escrow) contract, counted via the public Koios API and cross-verified against the Masumi explorer.',
    'The weekly series is rebuilt from the contract’s full on-chain transaction history (block timestamps, Monday-start UTC weeks); the current week appears once it completes.',
  ] : [
    'Transactions on the Masumi mainnet payment (escrow) contract, counted via the public Koios API and cross-verified against the Masumi explorer.',
    'The feed currently carries the cumulative total only — a time series lands when the source exposes one. We show what is measured, not an interpolation.',
  ],
})

// ── context + reference pages ────────────────────────────────────────────────
const mkPage = (slug, title, body) => writeFileSync(join(DIST, `${slug}.html`), shell(slug, title, body))
mkPage('market', 'Market', `
${kpis([
  { l: 'Agent token basket mcap', v: '$' + compact(w.agentTokens.basketMcap), f: '4 curated tokens' },
  { l: 'Basket 24h volume', v: '$' + compact(w.agentTokens.basketVol24h), f: 'trading volume' },
  { l: 'As of', v: new Date(w.agentTokens.asOf).toISOString().slice(5, 10), f: 'six-hour schedule', flag:noteFor('agentTokens') },
])}
${sec('Token basket', 'Market cap and daily change', `<div class="card" style="padding:6px 18px"><table><thead><tr><th>Token</th><th>Role</th><th style="text-align:right">Market cap</th><th style="text-align:right">24h</th></tr></thead><tbody>
${w.agentTokens.basket.map(t => `<tr><td class="p">${esc(t.label)} <span class="role" style="display:inline">· ${esc(t.symbol)}</span></td><td class="role">${esc(t.note)}</td><td class="num">$${compact(t.mcap)}</td><td class="num" style="color:${t.change24h >= 0 ? 'var(--live)' : 'var(--down)'}">${t.change24h >= 0 ? '+' : ''}${Number(t.change24h).toFixed(2)}%</td></tr>`).join('')}
</tbody></table></div>`)}
${fnotes([`Curated basket (FET/KITE/VIRTUAL/OLAS) — deliberately NOT CoinGecko's broad "AI Agents" category ($${compact(w.agentTokens.categories[0]?.mcap || 0)}, memecoin-contaminated), which is shown here only as reference.`, 'Market data is off-chain context, kept apart from measured on-chain activity.'])}`)
const catalogShare = w.x402Services.top2ListingSharePct ?? w.x402Services.top2SharePct
const catalogStale=quality.sources.find(s=>s.id==='x402Services').freshness==='review'
const catalogGap=w.x402Services.duplicateListings
  ? ' The API returned '+fmt(w.x402Services.returnedListings)+' rows. One listing appeared on two pages and was counted once.'
  : w.x402Services.unreturnedListings
  ? ' The API reported '+fmt(w.x402Services.reportedTotal)+' listings. We excluded '+fmt(w.x402Services.unreturnedListings)+' that the directory did not return.' : ''
mkPage('agent-supply', 'Agent supply', `
${kpis([
  { l: 'Official MCP servers', v: mcpText, ...supplyMeta('agentSupply') },
  { l: 'Smithery servers', v: observation('smithery')?compact(w.agentSupply.smitheryMcpServers):'—', f: supplyDate('smithery') },
  { l: 'Virtuals launched', v: virtuals.launchedAgents?compact(virtuals.launchedAgents):'—', ...supplyMeta('virtuals') },
  { l: 'x402 provider domains', v: fmt(w.x402Services.uniqueProviders), ...supplyMeta('x402Services') },
  { l: 'Solana agent accounts', v: w.solanaAgents?fmt(w.solanaAgents.totalAccounts):'—', f: 'upper bound', flag:noteFor('solanaAgents') },
])}
${sec('Supply by source', 'Where agents and services register.', `<div class="card pad">${hbars([
  ...(mcp?[{ label: 'Official MCP registry', flag:noteFor('agentSupply'), value: w.agentSupply.officialMcpServers }]:[]),
  ...(virtuals.launchedAgents?[{ label: 'Virtuals launched agents', flag:noteFor('virtuals'), value: virtuals.launchedAgents }]:[]),
  ...(virtuals.acpRegisteredAgents?[{ label: 'Virtuals ACP'+(noteFor('virtualsRegistrations')?'':' · '+supplyDate('virtualsRegistrations')), flag:noteFor('virtualsRegistrations'), value: virtuals.acpRegisteredAgents }]:[]),
  { label: 'x402 provider domains', flag:noteFor('x402Services'), value: w.x402Services.uniqueProviders },
  ...(w.solanaAgents?.registries ?? []).map(r => ({ label: r.label, value: r.accounts })),
], compact)}</div>`)}
${fnotes(['The official MCP count uses a complete registry scan. The Smithery figure comes from the last available directory snapshot.',...(catalogStale?['Bazaar refresh incomplete. Provider and listing counts use the previous snapshot from '+esc(w.x402Services.asOf.slice(0,10))+' UTC.']:[]),'Directories overlap in unknown proportion — never sum across rows.', 'Solana counts come directly from on-chain registry programs — an upper bound of registrations, not active agents.', `We counted ${fmt(w.x402Services.totalListings)} listings across ${fmt(w.x402Services.uniqueProviders)} provider domains.${catalogGap}${catalogShare == null ? "" : ` The two largest hosts account for about ${fmt(catalogShare)}% of listings.`} Listing counts fluctuate more than the number of providers.`])}`)
const sa = w.standardsAdoption
const AGENT_CHECKS = [['ucp', 'UCP'], ['mcpServerCard', 'MCP server card'], ['agentSkills', 'Agent skills'], ['webBotAuth', 'web-bot-auth'], ['a2aAgentCard', 'A2A agent card'], ['acp', 'ACP'], ['mpp', 'MPP'], ['x402', 'x402'], ['ap2', 'AP2']]
const saMap = Object.fromEntries(sa.rows.map(r => [r.check, r.value]))
mkPage('agentic-commerce', 'Agentic commerce', commercePage(sa,chartBox,esc))
mkPage('standards-adoption', 'Standards adoption', `
${kpis([
  { l: 'Domains scanned', v: compact(sa.meta.successfulDomains), f: `of ${compact(sa.meta.totalDomains)} attempted` },
  { l: 'Scan week', v: `week of ${esc(sa.meta.date.slice(5))}`, f: 'Cloudflare Radar · weekly', flag:noteFor('standardsAdoption') },
  { l: 'Standards tracked', v: AGENT_CHECKS.filter(([key])=>Number.isFinite(saMap[key])).length, f: 'agent-facing checks' },
])}
${sec('Agent standards on the open web', 'Domains by standard', `<div class="card pad"><div class="chart-sub" style="margin-bottom:6px">Domains exposing each standard · week of ${esc(sa.meta.date)}</div>${hbars(AGENT_CHECKS.map(([k, l]) => ({ label: l, value: saMap[k] })).filter(r=>Number.isFinite(r.value)), fmt)}</div>`)}
${sec('Web-infra context', 'Common web standards', `<div class="card pad">${hbars([['robotsTxt', 'robots.txt'], ['robotsTxtAiRules', 'robots.txt AI rules'], ['sitemap', 'sitemap'], ['oauthDiscovery', 'OAuth discovery'], ['contentSignals', 'content signals']].map(([k, l]) => ({ label: l, value: saMap[k] })).filter(r=>Number.isFinite(r.value)), fmt)}</div>`)}
${fnotes([`Weekly scan of ${fmt(sa.meta.successfulDomains)} popular domains by Cloudflare Radar — figures describe the scan week, not a single day.`, 'Denominators differ per check (x402 only meaningful for paid-content sites) — never compare shares across standards without this footnote.', 'UCP figure is suspected over-detection upstream; treat as ceiling.'])}${radarCredit}`)

mkPage('demand-developers', 'Demand & developers', `
${kpis([
  { l: `Inference · ${infDays.length} days`, v: compact(infDays.reduce((s2, r) => s2 + r.tokens, 0)), f: 'OpenRouter, tokenizer-specific', flag:noteFor('inferenceDemand') },
  { l: `Daily tokens · ${infDays.at(-1).date.slice(5)}`, v: compact(infDays.at(-1).tokens), f: 'latest full day' },
  { l: 'SDK downloads / week', v: compact(w.devAdoption.totalWeeklyAvg4w), ...supplyMeta('devAdoption') },
])}
${sec('Demand side', 'Inference volume, day by day.', chartBox('OpenRouter tokens per day', 'Daily demand · OpenRouter', infDays.map(r => ({ l: r.date, v: r.tokens })), { ranges: ['7D', '30D'], def: '30D' }), 'ai-demand')}
${sec('Supply side · developers', 'Payment-SDK adoption.', `<div class="card" style="padding:6px 18px"><table><thead><tr><th>Package</th><th>Registry</th><th style="text-align:right">Weekly avg</th></tr></thead><tbody>
${w.devAdoption.components.map(c => `<tr><td class="p">${esc(c.pkg)}</td><td class="role">${esc(c.registry)}</td><td class="num">${fmt(c.weeklyAvg4w)}</td></tr>`).join('')}
</tbody></table></div>`, 'developer-activity')}
${fnotes(['The basket sums downloads across packages, including dependencies and CI. npm uses 28 days and PyPI scales monthly downloads to a week.', 'Token counts are tokenizer-specific; use the trend, not cross-provider comparisons.'])}`)
mkPage('methodology', 'Methodology', `
${sec('Pipeline', 'From public chains to one file.', `<div class="card pad prose">
<p><b>1 · Pull.</b> We combine RPC logs, Dune query results, protocol APIs and third-party datasets.</p>
<p><b>2 · Decode.</b> Events are decoded and normalized per protocol family: transfer transactions, registrations, memos, channel events — deliberately not blended into one unit.</p>
<p><b>3 · Aggregate.</b> We use each source’s observation time for daily cutoffs. Cumulative snapshots may include a partial day. Corrections can revise historical values.</p>
<p><b>4 · Publish.</b> The public feeds separate protocol activity, web data and dated company disclosures. Each source has its own reporting period.</p></div>`)}
${sec('Reading the numbers', 'How to cite these figures', `<div class="card pad" style="font-size:13px;color:var(--muted);line-height:1.7"><ul style="margin-left:18px">
<li>We group daily figures by Coordinated Universal Time (UTC). Each day ends at midnight UTC. The chart excludes the day still in progress, so a live tracker may show a different total.</li>
<li>Treat transfer activity and registered identities as separate measures. Neither establishes active commercial use. Each section states what its number actually measures.</li>
<li>The animated total sums different event types that may overlap. Only its moving increment is estimated, using the last full x402 day. ACP V2 jobs are shown separately.</li></ul></div>`)}
${sec('Sources & attribution', 'Data sources', `<div class="card pad"><a href="/source-registry.json">Source registry · JSON ↗</a>
${quality.issues.map(issue=>`<p class="chart-sub">${esc(issue)}</p>`).join('')}
<table><thead><tr><th>Source</th><th>Measure and scope</th><th>Observed UTC</th></tr></thead><tbody>
${quality.sources.map(r=>`<tr><td class="p">${r.reference.startsWith('https://')?`<a href="${esc(r.reference)}">${esc(r.source)} ↗</a>`:esc(r.source)}</td><td>${esc(r.metric)}<br><small>${esc(r.limitation)}</small></td><td>${esc(r.asOf?.slice(0,10)||'—')}</td></tr>`).join('')}
</tbody></table></div>`)}`)
mkPage('data-api', 'Data API', `
${sec('Feeds', 'Everything the dashboard shows, as JSON.', `<div class="card" style="padding:8px 24px">
  <div class="ep"><span class="method">GET</span><a class="path" href="https://agenteconomy.to/data.json">https://agenteconomy.to/data.json ${icon('open',13)}</a>
    <div class="epd">On-chain feed (measured)</div>
    <div class="keys">${['x402', 'olas', 'virtualsAcp', 'erc8004Registry', 'baseAgentic', 'tempoMpp', 'sources', 'updatedAt'].map(k => `<span class="key">${k}</span>`).join('')}</div></div>
  <div class="ep"><span class="method">GET</span><a class="path" href="https://agenteconomy.to/web-sources.json">https://agenteconomy.to/web-sources.json ${icon('open',13)}</a>
    <div class="epd">Off-chain feed (sourced)</div>
    <div class="keys">${['agentTokens', 'x402Services', 'agentSupply', 'virtuals', 'devAdoption', 'masumi', 'solanaAgents', 'standardsAdoption', 'inferenceDemand', 'x402TokenSplit'].map(k => `<span class="key">${k}</span>`).join('')}</div></div>
  <div class="ep"><span class="method">GET</span><a class="path" href="/commerce-disclosures.json">https://dashboard.agenteconomy.to/commerce-disclosures.json ${icon('open',13)}</a>
    <div class="epd">Company disclosures with publication dates, reporting periods, sources and limitations</div></div>
  <div class="ep"><span class="method">GET</span><a class="path" href="https://agenteconomy.to/openapi.json">https://agenteconomy.to/openapi.json ${icon('open',13)}</a>
    <div class="epd">OpenAPI 3.1 reference for the public feeds</div></div>
  <div class="ep" style="border-bottom:0"><span class="method mcp">MCP</span><code class="path">https://agenteconomy.to/api/mcp</code>
    <div class="epd">Model Context Protocol server · read-only · no auth · <a href="https://agenteconomy.to/data#mcp">Connect an AI assistant ${icon('open',13)}</a></div>
    <div class="keys">${['list_protocols', 'get_protocol', 'get_off_chain', 'get_commerce_disclosures', 'get_data_freshness'].map(k => `<span class="key">${k}</span>`).join('')}</div></div>
</div>
<div class="chart-sub" style="margin:14px 2px 6px">No API key · no signup · CORS-open · try it:</div>
<pre>curl -s https://agenteconomy.to/data.json | jq '.x402.totalTxs'</pre>`)}
${fnotes(['Suggested citation: "…according to agenteconomy.to (agenteconomy.to/data.json)."', 'Monthly State of the Agent Economy reports live on the apex site: agenteconomy.to/reports.', 'Pipeline and site are built in the open: github.com/realdora/agenteconomy.'])}`)
for (const f of readdirSync(join(ROOT, 'fonts'))) copyFileSync(join(ROOT, 'fonts', f), join(DIST, 'fonts', f))
for (const f of readdirSync(join(ROOT, 'assets')).filter(f=>f==='creator.js'||/\.(png|svg)$/.test(f))) copyFileSync(join(ROOT,'assets',f),join(DIST,'assets',f))
writeFileSync(join(DIST, 'commerce-disclosures.json'), JSON.stringify(commerceFeed(), null, 2) + '\n')
// The apex site proxies /data.json + /web-sources.json from this domain — the
// contract MUST survive the cutover, so the feeds ship inside every deploy.
for (const f of ['data.json', 'web-sources.json', 'tempo-data.json', 'monthly-reports.json', 'coverage-extensions.json']) {
  if (existsSync(join(DATA, f))) copyFileSync(join(DATA, f), join(DIST, f))
}
writeFileSync(join(DIST, 'robots.txt'), ['User-Agent: *', 'Allow: /', '', ...['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'anthropic-ai', 'CCBot', 'ChatGPT-User', 'Bingbot'].flatMap(b => [`User-Agent: ${b}`, 'Allow: /', '']), ''].join('\n'))
writeFileSync(join(DIST, 'vercel.json'), JSON.stringify({
  cleanUrls: true,
  trailingSlash: false,
  redirects: [{ source: '/data', destination: '/data-api', permanent: true }],
  headers: [
    {
      source: '/(.*)',
      headers: [
        { key: 'X-Robots-Tag', value: 'noindex, follow' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()' },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        // Enforced (not report-only). 'unsafe-inline' stays because the shell
        // inlines its CSS/JS/GA snippet by design — the policy still blocks
        // external script/object/frame injection outside the GA origin.
        {
          key: 'Content-Security-Policy',
          value: [
            "default-src 'self'",
            "base-uri 'self'",
            "object-src 'none'",
            "frame-ancestors 'none'",
            "form-action 'self'",
            "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com",
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data: https://www.googletagmanager.com https://*.google-analytics.com",
            "font-src 'self'",
            "connect-src 'self' https://agenteconomy.to/api/sources https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com",
            'upgrade-insecure-requests',
          ].join('; '),
        },
      ],
    },
    { source: '/(data|web-sources|tempo-data|commerce-disclosures).json', headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }, { key: 'Cache-Control', value: 's-maxage=300, stale-while-revalidate=600' }] },
    { source: '/fonts/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
  ],
}, null, 2))
console.log('dashboard build: 15 pages + feeds + robots + vercel.json -> dist/')
