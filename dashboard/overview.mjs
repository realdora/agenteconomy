import { icon, artwork } from './ui.mjs'

const date = d => new Date(d).toLocaleDateString('en-US', {month:'short',day:'numeric', timeZone:'UTC'})
const trend = series => {
  if (!series?.length) return 'Totals only'
  const max = Math.max(...series,1)
  const points = series.map((v,i)=>[i*108/Math.max(1,series.length-1),27-v*24/max].join(',')).join(' ')
  return `<svg width="112" height="30" viewBox="-2 0 112 30" aria-hidden="true"><polygon points="0,27 ${points} 108,27" fill="#009e66" opacity=".09"/><polyline points="${points}" stroke="#009e66" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" fill="none"/></svg>`
}

export function overviewPage({ d,w, totalEvents, perSec, lastDay, regC, acpC, xDaily, IDX, OFFCHAIN, PROTO_NAMES, esc, compact, fmt, chartBox }) {
  const highlights = [
    ['x402','USD settled', '$'+compact(d.x402.totalVolume),'x402'],
    ['erc-8004','Registered agents', compact(d.erc8004Registry.totalAgents),'ERC-8004'],
    ['agent-supply','Protocol families',IDX.length,'On-chain'],
    ['chains','Chains covered',d.x402.chainsTracked+'+','x402']
  ]
  const facilitator=d.x402.protocols[0]
  const tempo=d.tempoMpp.daily.filter(r=>r.day<d.updatedAt.slice(0,10)).at(-1)
  const rows=[
    ['erc-8004','New registrations',regC.at(-1).day,fmt(regC.at(-1).agents)],
    ['virtuals-acp','Commerce memos',acpC.at(-1).day,fmt(acpC.at(-1).memos)],
    ['tempo-mpp','Channel events',tempo.day,fmt(tempo.events)],
    ['x402',facilitator.name==='Other'?'Other facilitators':facilitator.name+' share',null,facilitator.share+'%']
  ]
  const daily=chartBox('x402 settlements','Daily transactions · UTC', xDaily.slice(-90).map(r=>({l:r.day,v:r.txs})), { ranges:['7D','30D','60D','90D'],def:'60D',line:true })
  const offSlugs=OFFCHAIN.map(o=>o.href.slice(1))
  return `<section class="summary card" aria-label="Index summary">
  <div class="hero">${artwork}
    <div class="counter"><div class="eyebrow">Total events indexed <button class="toggle" aria-label="Pause estimate" title="Pause estimate">${icon('pause',13)}${icon('play',13)}</button></div>
    <div id="bignum" data-v="${totalEvents}" data-rate="${perSec}">${fmt(totalEvents)}</div>
    <div class="rate"><span>${icon('demand-developers',15)} +${perSec.toFixed(2)}/s</span> Estimated from x402 activity on ${date(lastDay.day)}</div>
    <p class="explain">Measured total ${fmt(totalEvents)} · Estimate resets on refresh</p></div>
  </div>
  <div class="highlights">${highlights.map(([id,label,value,caption],i)=>`<a href="${['/x402','/erc-8004','#protocols','/x402#distribution'][i]}"><div>${icon(id,16)}${label}</div><b>${value}</b><small>${caption}</small></a>`).join('')}</div>
  </section>
  <div class="pulse">${daily}
  <section class="brief card"><h2>Latest readings</h2><p class="chart-sub">Most recent observation by source</p>
  ${rows.map(([slug,label,day,n])=>`<a href="/${slug}${day?'':'#distribution'}"><span class="badge ${slug}">${icon(slug,17)}</span><div><strong>${esc(label)}</strong><small>${PROTO_NAMES[slug]} · ${day?date(day):'share'}</small></div><b>${esc(n)}</b></a>`).join('')}
  </section></div>
  <section class="sec" id="protocols"><div class="section-title"><h2>Protocol index</h2><span>On-chain · ${IDX.length} families</span></div>
  <div class="ledger card"><div class="ledger-row headings"><button data-sort="name">Protocol ${icon('sort',13)}</button><button data-sort="total">Total events ${icon('sort',13)}</button><span>Event type</span><span>Recent activity</span></div>
  <div id="entries">${IDX.map(r=>`<a class="ledger-row" href="/${r.slug}" data-name="${PROTO_NAMES[r.slug]}" data-total="${r.ev}" title="${esc(r.role)}"><div><span class="badge ${r.slug}">${icon(r.slug)}</span>${PROTO_NAMES[r.slug]}</div><b>${fmt(r.ev)}</b><span>${r.unit}${r.extra?`<small>${r.extra.slice(3)}</small>`:''}</span><div class="trend">${trend(r.s)}<small>${r.s?r.s.length+' '+(r.grain.endsWith('weeks')?'weeks':'obs.'):''}</small></div>${icon('next',15)}</a>`).join('')}</div></div></section>
  <section class="sec"><div class="section-title"><h2>Market & infrastructure</h2><span>Off-chain · ${date(w.updatedAt)}</span></div>
  <div class="context">${OFFCHAIN.map((o,i)=>`<a class="card" href="${o.href}"><div>${icon(offSlugs[i])}${esc(o.l)}${icon('open',14)}</div><b>${esc(o.v)}</b><p>${esc(o.s)}</p></a>`).join('')}</div></section>`
}
