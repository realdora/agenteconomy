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
  const max = Math.max(1,...recent.map(r=>r.value))
  const y = r => 29-25*r.value/max
  const x = r => 110-gap(r)*4
  const line = !weekly && recent.length===28
  const plot = line
    ? `<polyline points="${recent.map(r=>x(r)+','+y(r)).join(' ')}" stroke="#00794e" stroke-width="1.8" fill="none"/><circle cx="110" cy="${y(last)}" r="2" fill="#009E66"/>`
    : recent.map(r=>`<rect x="${x(r)-1.5}" y="${y(r)}" width="3" height="${29-y(r)}" fill="#359772"/>`).join('')
  return {last,delta,period:weekly?'WoW':'7D',plot:`<svg viewBox="0 0 114 32" width="114" height="32" aria-hidden="true">${plot}</svg><small>28 ${weekly?'weeks':'days'}</small>`}
}

export function overviewPage({ d,w,acp,shares,totalEvents,perSec,lastDay,regC,acpC,xDaily,masumiW,closed,IDX,OFFCHAIN,PROTO_NAMES,esc,compact,fmt,chartBox }) {
  const olas = d.olas.weekly.filter(r=>Date.parse(r.week)+7*dayMs<=Date.parse(d.olas.asOf))
  const metrics = {
    x402:series(xDaily,'txs'),olas:series(olas,'txs',true),
    'virtuals-acp':series(acpC,'memos'),'erc-8004':series(regC,'agents'),
    'tempo-mpp':series(closed(d.tempoMpp.daily),'events'),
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
  <p class="legend">7D compares two consecutive seven-day totals. WoW compares complete weeks. A dash indicates missing coverage or a zero baseline.</p></section>
  <section class="sec"><div class="section-title"><h2>Market & infrastructure</h2><span>Off-chain · ${date(w.updatedAt)}</span></div>
  <div class="context">${OFFCHAIN.map(o=>`<a class="card" href="${o.href}"><div>${esc(o.l)}${icon('open',14)}</div><b>${esc(o.v)}</b><p>${esc(o.s)}</p></a>`).join('')}</div></section>`
}
