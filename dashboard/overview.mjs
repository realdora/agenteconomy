import { icon } from './ui.mjs'
import { protocolMark } from './marks.mjs'
const dayMs = 86400000
const date = value => new Date(value).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
const sum = rows => rows.reduce((total,row)=>total+row.value,0)
const colors = ['#00794e','#41a47d','#77bb9b','#9fc9b5','#b0c2b9','#676e66','#a29d91']

function change(current, previous) {
  if (!previous) return '—'
  const percent = (current / previous - 1) * 100
  return `<span class="${percent<0?'loss':'gain'}">${percent>0?'+':''}${percent.toFixed(1)}%</span>`
}

function trendBars(recent,last,weekly) {
  const step = (weekly ? 7 : 1)*dayMs
  const byDate = new Map(recent.map(r=>[r.date,r.value]))
  const max = Math.max(1,...byDate.values())
  let missing = 0, zeros = 0
  const bars = Array.from({length:28},(_,i)=>{
    const day = new Date(Date.parse(last.date)-(27-i)*step).toISOString().slice(0,10)
    const value = byDate.get(day) ?? null
    const state = value===null ? 'missing' : value===0 ? 'zero' : 'value'
    if (state==='missing') missing++
    if (state==='zero') zeros++
    const height = value===null ? 25 : value===0 ? 1.5 : Math.max(2.5,25*value/max)
    const label = (weekly?'Week of ':'')+day+' · '+(value===null?'No record':value.toLocaleString('en-US'))
    return `<rect class="bar-${state}" x="${1+i*5}" y="${(28-height).toFixed(2)}" width="3.6" height="${height.toFixed(2)}" rx=".7"><title>${label}</title></rect>`
  }).join('')
  const unit = weekly?'weeks':'days'
  const summary = `28 ${unit} ending ${last.date}, ${zeros} zero, ${missing} without records`
  return `<svg viewBox="0 0 141 31" width="141" height="31" role="img" aria-label="${summary}">${bars}</svg><small>${missing?(28-missing)+'/':''}28 ${unit}</small>`
}

function series(rows,key,weekly=false) {
  const values = rows.map(row=>({date:row[weekly?'week':'day'],value:row[key]}))
  const last = values.at(-1)
  if (!last) return {plot:'',delta:'—',period:'',last:null}
  const spacing = weekly ? 7 : 1
  const gap = row => (Date.parse(last.date)-Date.parse(row.date))/dayMs/spacing
  const recent = values.filter(row=>gap(row)<28)
  const span = weekly?1:7
  const both = recent.filter(row=>gap(row)<2*span)
  const complete = both.length===span*2 && both.every((r,i)=>gap(r)===both.length-i-1)
  const delta = complete?change(sum(both.slice(span)),sum(both.slice(0,span))):'—'
  return {last,delta,period:weekly?'WoW':'7D',plot:trendBars(recent,last,weekly)}
}

export function overviewPage({ registryChangeBlocked,d,w,acp,shares,totalEvents,perSec,lastDay,regC,tD,xDaily,masumiW,closed,IDX,OFFCHAIN,PROTO_NAMES,esc,compact,fmt,chartBox }) {
  const olas = d.olas.weekly.filter(r=>Date.parse(r.week)+7*dayMs<=Date.parse(d.olas.asOf))
  const metrics = {
    x402:series(xDaily,'txs'),olas:series(olas,'txs',true),
    'virtuals-acp':series(acp?.daily||[],'completed'),'erc-8004':series(regC,'agents'),
    'tempo-mpp':series(tD,'events'),
    'base-agentic':series(closed(d.baseAgentic.daily),'total'),
    masumi:series(masumiW,'txs',true)
  }
  const digits=fmt(totalEvents)
  const coverage = d.x402.dailyCoverage
  const changedScope = [coverage?.expandedCoverageFrom,coverage?.celoFrom].some(
    day=>day && xDaily.slice(-14)[0].day < day && lastDay.day >= day)
  if (changedScope) metrics.x402.delta = '—'
  if (registryChangeBlocked) metrics['erc-8004'].delta = '—'
  const sorted = [...IDX].sort((a,b)=>b.ev-a.ev)
  const totalName = r=>r.slug==='virtuals-acp'?'Virtuals · legacy memos':PROTO_NAMES[r.slug]
  const parts = sorted.slice(0,5).map(r=>[totalName(r),r.ev])
  const tail = sorted.slice(5)
  parts.push([tail.map(totalName).join(' + '),tail.reduce((n,r)=>n+r.ev,0)])
  const share = v => v*100/totalEvents
  const mix = parts.map(([label,n],i)=>`<div><i style="background:${colors[i]}"></i>${label}<b>${share(n)<0.1?'&lt;0.1':share(n).toFixed(1)}%</b><span>${compact(n)}</span></div>`).join('')
  const month = d.x402.monthly.at(-1)
  const highlights = [
    ['/x402','x402','Gross transfer volume','$'+compact(d.x402.totalVolume),'$'+compact(month.vol)+' · '+month.month.replace(/ (\d{2})$/,' 20$1')],
    ['/erc-8004','erc-8004','Registration events',(d.erc8004Registry.totalAgents/1e6).toFixed(2)+'M','ERC-8004 registry'],
    ['#protocols','agent-supply','Protocol families',IDX.length],
    ['/x402#distribution','chains','Chains shown',d.x402.chains.length]
  ]
  const tempo = metrics['tempo-mpp'].last
  const weekChange = metric => metric.delta+'<span class="metric-period">7D</span>'
  const readings = [
    ['x402','Tracked activity',fmt(lastDay.txs),lastDay.day,changedScope?'Coverage changed':weekChange(metrics.x402)],
    ['erc-8004','New registrations',fmt(regC.at(-1).agents),regC.at(-1).day,registryChangeBlocked?'7D change under review':weekChange(metrics['erc-8004'])],
    ['virtuals-acp','Completed jobs · 7D',acp?fmt(acp.completed):'—',acp?.to,'ACP V2 · EVM'],
    ['tempo-mpp','Channel events',tempo?fmt(tempo.value):'—',tempo?.date,'']
  ]
  // A single date is accurate only when all four source windows end together.
  const sameDay = readings.every(([, , ,day]) => day===lastDay.day)
  const metric = (url,mark,title,value,caption,note='',stamp='') => `<a href="${url}">
    <div>${mark}${title}${stamp?`<span class="metric-date">${stamp}</span>`:''}</div>
    <strong>${value}</strong>${caption ? `<span>${caption}</span>` : ''}
    ${note?`<small>${note}</small>`:''}</a>`
  const daily = chartBox('Daily x402 activity','',xDaily.slice(-60).map(r=>({l:r.day,v:r.txs})),{ranges:['7D','30D','60D'],def:'60D'})
  return `<section class="summary card" aria-label="Index summary">
  <div class="mast">
    <div class="index-counter">
      <div class="counter-title">Total events indexed</div>
      <div id="bignum" data-v="${totalEvents}" data-rate="${perSec}">${Array.from(digits,(c,i)=>c===','?'<span class="separator">,</span>':`<span class="digit${i>=digits.length-3?' accent':''}">${c}</span>`).join('')}</div>
      <p><b>+${perSec.toFixed(2)}/s</b> Estimated from x402 activity on ${date(lastDay.day)}.</p>
    </div>
    <div class="composition"><div class="counter-title">Share of measured events</div>
      <div class="stack">${parts.map(([,n],i)=>`<i style="width:${share(n)}%;background:${colors[i]}"></i>`).join('')}</div>
      ${mix}
    </div>
  </div>
  </section>
  <section class="readings" aria-label="Overview metrics">
  <div class="metric-pair">
    <div class="metric-grid highlights" role="group" aria-label="Index highlights">${highlights.map(([url,id,title,value,caption=''])=>
      metric(url,icon(id,20),title,value,esc(caption))).join('')}</div>
    <div class="section-title"><h2 id="latest-readings">Latest readings</h2><span>${sameDay?date(lastDay.day)+' · ':''}UTC</span></div>
    <div class="metric-grid dispatch" role="group" aria-labelledby="latest-readings">${readings.map(([slug,label,n,day,note])=>
      metric('/'+slug,protocolMark(slug),PROTO_NAMES[slug],n,label,note,sameDay?'':day?date(day):'Pending')).join('')}</div>
  </div>
  ${shares.length?`<p><a href="/x402#distribution">${esc(shares[0].label)} · ${shares[0].value}% of tracked x402 activity on ${date(lastDay.day)} · ${fmt(shares[0].count)} of ${fmt(lastDay.txs)} records. ↗</a></p>`:''}</section>
  <div class="daily">${daily}</div>
  <section class="sec" id="protocols"><div class="section-title"><h2>Protocol index</h2><span>On-chain · ${IDX.length} families · Includes Base activity</span></div>
  <div class="ledger card"><div class="ledger-row headings"><button data-sort="name" aria-controls="entries">Protocol ${icon('sort',13)}</button><button data-sort="total" data-dir="desc" aria-label="All time sorted descending" aria-controls="entries">All time ${icon('sort',13)}</button><span>Latest</span><span>Change</span><span>Trend</span></div>
  <div id="entries">${sorted.map(r=>{
    const {last,delta,period,plot}=metrics[r.slug]
    return `<a class="ledger-row" href="/${r.slug}" data-name="${PROTO_NAMES[r.slug]}" data-total="${r.ev}" title="${esc(r.role)}">
    <div>${protocolMark(r.slug)}<div>${PROTO_NAMES[r.slug]}<small>${r.unit}</small></div></div>
    <b>${fmt(r.ev)}${r.slug==='virtuals-acp'?'<small>legacy memos</small>':''}</b><div>${last?fmt(last.value):'—'}<small>${period==='WoW'?'Week of ':''}${last?date(last.date):''}</small></div>
    <div>${delta}<small>${delta==='—'?'':period}</small></div><div class="trend">${plot}</div></a>`
  }).join('')}</div></div>
  <p class="trend-key"><span>Activity</span><span>Zero</span><span>No record</span></p>
  <p class="legend">7D compares two consecutive seven-day totals. WoW compares complete weeks. A dash indicates missing coverage or a zero baseline.</p></section>
  <section class="sec"><div class="section-title"><h2>Market & infrastructure</h2><span>Off-chain · ${date(w.updatedAt)}</span></div>
  <div class="context">${OFFCHAIN.map(o=>`<a class="card" href="${o.href}"><div>${esc(o.l)}${icon('open',14)}</div><b>${esc(o.v)}</b><p>${esc(o.s)}</p></a>`).join('')}</div></section>`
}
