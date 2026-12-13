import { icon } from './ui.mjs'
import { protocolMark } from './marks.mjs'
import tempoAudit from '../ops/audit/verification-20261212/tempo-zero-days.json' with {type:'json'}

const dayMs = 86400000
const date = value => new Date(value).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
const sum = rows => rows.reduce((total,row)=>total+row.value,0)
const colors = ['#00794e','#41a47d','#77bb9b','#9fc9b5','#b0c2b9','#676e66','#a29d91']

function change(current, previous) {
  if (!previous) return '—'
  const percent = (current / previous - 1) * 100
  return `<span class="${percent<0?'loss':'gain'}">${percent>0?'+':''}${percent.toFixed(1)}%</span>`
}

// Keep each UTC period in its own slot. Evidence of a zero is used only
// to annotate the chart, never to change the published series or deltas.
function trendBars(recent,last,weekly,verifiedZeros) {
  const step = (weekly ? 7 : 1)*dayMs
  const byDate = new Map(recent.map(r=>[r.date,r.value]))
  const max = Math.max(1,...byDate.values())
  let missing = 0, zeros = 0
  const bars = Array.from({length:28},(_,i)=>{
    const day = new Date(Date.parse(last.date)-(27-i)*step).toISOString().slice(0,10)
    const value = byDate.get(day) ?? (verifiedZeros?.has(day) ? 0 : null)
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

const tempoZeros = new Set(Object.keys(tempoAudit.zeroDayManifests))

function series(rows,key,weekly=false,verifiedZeros) {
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
  return {last,delta,period:weekly?'WoW':'7D',plot:trendBars(recent,last,weekly,verifiedZeros)}
}

export function overviewPage({ d,w,acp,shares,totalEvents,perSec,lastDay,regC,acpC,xDaily,masumiW,closed,IDX,OFFCHAIN,PROTO_NAMES,esc,compact,fmt,chartBox }) {
  const olas = d.olas.weekly.filter(r=>Date.parse(r.week)+7*dayMs<=Date.parse(d.olas.asOf))
  const metrics = {
    x402:series(xDaily,'txs'),olas:series(olas,'txs',true),
    'virtuals-acp':series(acpC,'memos'),'erc-8004':series(regC,'agents'),
    'tempo-mpp':series(closed(d.tempoMpp.daily),'events',false,tempoZeros),
    'base-agentic':series(closed(d.baseAgentic.daily),'total'),
    masumi:series(masumiW,'txs',true)
  }
  const expanded = d.x402.dailyCoverage?.expandedCoverageFrom
  const changedScope = expanded && xDaily.slice(-14)[0].day < expanded && lastDay.day >= expanded
  if (changedScope) metrics.x402.delta = '—'
  const sorted = [...IDX].sort((a,b)=>b.ev-a.ev)
  const parts = sorted.slice(0,5).map(r=>[PROTO_NAMES[r.slug],r.ev])
  const tail = sorted.slice(5)
  parts.push([tail.map(r=>PROTO_NAMES[r.slug]).join(' + '),tail.reduce((n,r)=>n+r.ev,0)])
  const share = v => v*100/totalEvents
  const mix = parts.map(([label,n],i)=>`<div><i style="background:${colors[i]}"></i>${label}<b>${share(n)<0.1?'&lt;0.1':share(n).toFixed(1)}%</b><span>${compact(n)}</span></div>`).join('')
  const month = d.x402.monthly.at(-1)
  const highlights = [
    ['/x402','Gross transfer volume','$'+compact(d.x402.totalVolume),'$'+compact(month.vol)+' · '+month.month],
    ['/erc-8004','Registered agents',(d.erc8004Registry.totalAgents/1e6).toFixed(2)+'M','ERC-8004 registry'],
    ['#protocols','Protocol families',IDX.length,'Including Base activity'],
    ['/x402#distribution','Chains shown',d.x402.chains.length,'Ranked by activity']
  ]
  const readings = [
    ['x402','Tracked activity',fmt(lastDay.txs),date(lastDay.day),changedScope?'Coverage changed':metrics.x402.delta+' · 7D'],
    ['erc-8004','New registrations',fmt(regC.at(-1).agents),date(regC.at(-1).day),metrics['erc-8004'].delta+' · 7D'],
    ['virtuals-acp','Completed jobs · 7D',acp?fmt(acp.completed):'—',acp?date(acp.to):'Pending','ACP V2 · EVM'],
    ['tempo-mpp','Channel events',metrics['tempo-mpp'].last ? fmt(metrics['tempo-mpp'].last.value) : '—',metrics['tempo-mpp'].last?date(metrics['tempo-mpp'].last.date):'—','Last observation']
  ]
  const daily = chartBox('Daily x402 activity','Complete UTC days',xDaily.slice(-60).map(r=>({l:r.day,v:r.txs})),{ranges:['7D','30D','60D'],def:'60D'})
  return `<section class="summary card" aria-label="Index summary">
  <div class="mast">
    <div class="index-counter">
      <div class="counter-title">Total events indexed</div>
      <div id="bignum" data-v="${totalEvents}" data-rate="${perSec}"><span class="digit">${fmt(totalEvents).slice(0,-3)}</span><span class="digit accent">${fmt(totalEvents).slice(-3)}</span></div>
      <p><b>+${perSec.toFixed(2)}/s</b> Estimated from x402 activity on ${date(lastDay.day)}.</p>
    </div>
    <div class="composition"><div class="counter-title">Share of measured events</div>
      <div class="stack">${parts.map(([,n],i)=>`<i style="width:${share(n)}%;background:${colors[i]}"></i>`).join('')}</div>
      ${mix}
    </div>
  </div>
  <div class="highlights">${highlights.map(([url,label,value,note])=>`<a href="${url}"><div>${label}</div><b>${value}</b><small>${note}</small></a>`).join('')}</div></section>
  <section class="readings"><h2>Latest readings</h2>
  <div class="dispatch">${readings.map(([slug,label,n,day,note])=>`<a href="/${slug}"><div>${protocolMark(slug)}${PROTO_NAMES[slug]}</div><strong>${n}</strong><span>${label}</span><small>${day} · ${note}</small></a>`).join('')}</div>
  ${shares.length?`<p><a href="/x402#distribution">${esc(shares[0].label)} · ${shares[0].value}% of tracked x402 activity on ${date(lastDay.day)} · ${fmt(shares[0].count)} of ${fmt(lastDay.txs)} records. ↗</a></p>`:''}</section>
  <div class="daily">${daily}</div>
  <section class="sec" id="protocols"><div class="section-title"><h2>Protocol index</h2><span>On-chain · ${IDX.length} families</span></div>
  <div class="ledger card"><div class="ledger-row headings"><button data-sort="name">Protocol ${icon('sort',13)}</button><button data-sort="total">All time ${icon('sort',13)}</button><span>Latest</span><span>Change</span><span>Trend</span></div>
  <div id="entries">${sorted.map(r=>{
    const {last,delta,period,plot}=metrics[r.slug]
    return `<a class="ledger-row" href="/${r.slug}" data-name="${PROTO_NAMES[r.slug]}" data-total="${r.ev}" title="${esc(r.role)}">
    <div>${protocolMark(r.slug)}<div>${PROTO_NAMES[r.slug]}<small>${r.unit}</small></div></div>
    <b>${fmt(r.ev)}</b><div>${last?fmt(last.value):'—'}<small>${period==='WoW'?'Week of ':''}${last?date(last.date):''}</small></div>
    <div>${delta}<small>${delta==='—'?'':period}</small></div><div class="trend">${plot}</div></a>`
  }).join('')}</div></div>
  <p class="trend-key"><span>Activity</span><span>Zero</span><span>No record</span></p>
  <p class="legend">7D compares two consecutive seven-day totals. WoW compares complete weeks. A dash indicates missing coverage or a zero baseline.</p></section>
  <section class="sec"><div class="section-title"><h2>Market & infrastructure</h2><span>Off-chain · ${date(w.updatedAt)}</span></div>
  <div class="context">${OFFCHAIN.map(o=>`<a class="card" href="${o.href}"><div>${esc(o.l)}${icon('open',14)}</div><b>${esc(o.v)}</b><p>${esc(o.s)}</p></a>`).join('')}</div></section>`
}
