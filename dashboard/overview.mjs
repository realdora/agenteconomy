import { picker, protocolMark, counterArt } from './directions.mjs'
import { icon } from './ui.mjs'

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

  const tempo=d.tempoMpp.daily.filter(r=>r.day<d.updatedAt.slice(0,10)).at(-1)
  const rows=[
    ['erc-8004','New registrations',regC.at(-1).day,fmt(regC.at(-1).agents)],
    ['virtuals-acp','Commerce memos',acpC.at(-1).day,fmt(acpC.at(-1).memos)],
    ['tempo-mpp','Channel events',tempo.day,fmt(tempo.events)],
    ['x402','Settlements',lastDay.day,fmt(lastDay.txs)]
  ]
  rows.sort((a,b)=>b[2].localeCompare(a[2]))
  const daily=chartBox('x402 settlements','Daily transactions · UTC', xDaily.slice(-90).map(r=>({l:r.day,v:r.txs})), { ranges:['7D','30D','60D','90D'],def:'60D',line:true })
  const offSlugs=OFFCHAIN.map(o=>o.href.slice(1))
  return `${picker}<section class="summary card" aria-label="Index summary">
  <div class="index-counter">
    ${counterArt(xDaily)}<div class="counter-title">Total events indexed</div>
    <div id="bignum" data-v="${totalEvents}" data-rate="${perSec}">${fmt(totalEvents).slice(0,-3)}<span class="digit accent">${fmt(totalEvents).slice(-3)}</span></div>
    <p><b>+${perSec.toFixed(2)}/s</b> Estimated from x402 settlements on ${date(lastDay.day)}.</p>
  </div>
  <div class="highlights">${highlights.map(([id,label,value,caption],i)=>`<a href="${['/x402','/erc-8004','#protocols','/x402#distribution'][i]}"><div>${label}</div><b>${value}</b><small>${caption}</small></a>`).join('')}</div>
  </section>
  <div class="pulse">${daily}
  <section class="readings"><h2>Latest readings</h2>
  <table><thead><tr><th scope="col">Protocol</th><th scope="col">UTC date</th><th scope="col">Value</th></tr></thead>
  <tbody>${rows.map(([slug,label,day,n])=>`<tr><th scope="row"><a class="reading-name" href="/${slug}">${protocolMark(slug)}<span>${PROTO_NAMES[slug]}<small>${esc(label)}</small></span></a></th><td><time datetime="${day}">${date(day)}</time></td><td>${esc(n)}</td></tr>`).join('')}</tbody></table>
  </section></div>
  <section class="sec" id="protocols"><div class="section-title"><h2>Protocol index</h2><span>On-chain · ${IDX.length} families</span></div>
  <div class="ledger card"><div class="ledger-row headings"><button data-sort="name">Protocol ${icon('sort',13)}</button><button data-sort="total">Total events ${icon('sort',13)}</button><span>Event type</span><span>Recent activity</span></div>
  <div id="entries">${IDX.map(r=>`<a class="ledger-row" href="/${r.slug}" data-name="${PROTO_NAMES[r.slug]}" data-total="${r.ev}" title="${esc(r.role)}"><div>${protocolMark(r.slug)}${PROTO_NAMES[r.slug]}</div><b>${fmt(r.ev)}</b><span>${r.unit}${r.extra?`<small>${r.extra.slice(3)}</small>`:''}</span><div class="trend">${trend(r.s)}<small>${r.s?r.s.length+' '+(r.grain.endsWith('weeks')?'weeks':'obs.'):''}</small></div>${icon('next',15)}</a>`).join('')}</div></div></section>
  <section class="sec"><div class="section-title"><h2>Market & infrastructure</h2><span>Off-chain · ${date(w.updatedAt)}</span></div>
  <div class="context">${OFFCHAIN.map((o,i)=>`<a class="card" href="${o.href}"><div>${icon(offSlugs[i])}${esc(o.l)}${icon('open',14)}</div><b>${esc(o.v)}</b><p>${esc(o.s)}</p></a>`).join('')}</div></section>`
}
