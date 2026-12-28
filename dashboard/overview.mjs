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

export function overviewPage({ registryChangeBlocked,d,w,acp,shares,totalEvents,perSec,lastDay,regC,tD,xDaily,masumiW,closed,IDX,OFFCHAIN,PROTO_NAMES,esc,compact,fmt,readingCharts,noteFor }) {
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
  const percentage = n => (share(n)<0.1?'&lt;0.1':share(n).toFixed(1))+'%'
  const mix = parts.map(([label,n],i)=>`<div><i style="background:${colors[i]}"></i>${label}<b>${percentage(n)}</b><span>${compact(n)}</span></div>`).join('')
  const month = d.x402.monthly.at(-1)
  const readings = [
    {slug:'x402', label:'Tracked activity', source:'x402Daily', review:changedScope?'Coverage changed':''},
    {slug:'erc-8004', label:'New registrations', source:'erc8004Registry', review:registryChangeBlocked?'7D change under review':''},
    {slug:'virtuals-acp', short:'Virtuals', label:'Completed jobs · 7D', source:'acpV2'},
    {slug:'tempo-mpp', short:'Tempo', label:'Channel events', source:'tempoMpp'}
  ]
  const buttons=[], panels=[]
  for(const {slug,short,label,source,review} of readings){
    const first=slug==='x402', jobs=slug==='virtuals-acp'
    const {last,delta}=metrics[slug]
    const chart=readingCharts[slug]
    const when=jobs&&acp?date(acp.from)+' – '+date(acp.to):last?date(last.date):'Pending'
    const value=last?fmt(jobs?acp.completed:last.value):'—'
    const name=PROTO_NAMES[slug]
    const comparison=first||slug==='erc-8004'
    const note=noteFor(source)
    const status=review || note?.label || (!chart?'Under review':'')
    const change=!status&&comparison&&delta!=='—'?delta:''
    const id='reading-'+slug
    buttons.push(`<button role="tab" class="pick" type="button" id="tab-${slug}" aria-controls="${id}" aria-selected="${first}" tabindex="${first?0:-1}">
      <span class="pick-name">${protocolMark(slug)}<span class="long-name">${name}</span><span class="short-name">${short||name}</span></span>
      <span class="when">${when}</span><strong>${value}</strong><span class="pick-desc">${label}</span>
      ${change||status?`<span class="shift">${status||change+' · 7D'}</span>`:''}${icon('next')}</button>`)
    const href=first?'/x402#distribution':'/'+slug
    const lead=shares[0]
    const detail=first?`<b>${d.x402.chains.length} chains shown</b>${lead?` · ${esc(lead.label)} · ${lead.value}% of tracked x402 activity on ${date(lastDay.day)} · ${fmt(lead.count)} of ${fmt(lastDay.txs)} records.`:''}`:'View '+name+' data'
    panels.push(`<div id="${id}" class="daily" role="tabpanel" aria-labelledby="tab-${slug}" ${first?'':'hidden'}>
      <div class="current-reading"><div><span>${label} · ${when} UTC</span><strong>${value}</strong></div>
        ${change?`<div class="change-week">${change}<small>7-day change</small></div>`:''}</div>
      ${status?`<p class="reading-status">${status}${note?.body?' · '+esc(note.body):''}</p>`:''}
      ${chart}
      <a class="more" href="${href}">${detail} ↗</a></div>`)
  }
  return `<section class="summary" aria-label="Index summary">
  <div class="mast">
    <div class="index-counter">
      <div class="counter-title">Total events indexed <a href="#protocols">${IDX.length} protocol families</a></div>
      <div id="bignum" data-v="${totalEvents}" data-rate="${perSec}">${Array.from(digits,(c,i)=>c===','?'<span class="separator">,</span>':`<span class="digit${i>=digits.length-3?' accent':''}">${c}</span>`).join('')}</div>
      <p><b>+${perSec.toFixed(2)}/s</b> Estimated from x402 activity on ${date(lastDay.day)}.</p>
      <div class="supporting">
        <a href="/x402"><span>x402 gross transfers</span><strong>$${compact(d.x402.totalVolume)}</strong><small>$${compact(month.vol)} · ${esc(month.month.replace(/ (\d{2})$/,' 20$1'))}</small></a>
        <a href="/erc-8004"><span>ERC-8004 registrations</span><strong>${(d.erc8004Registry.totalAgents/1e6).toFixed(2)}M</strong><small>All time</small></a>
      </div>
    </div>
    <div class="composition">
      <button type="button" class="mix-button" aria-expanded="false" aria-controls="mix-rows"><span>Event share</span><span>${parts[0][0]} <b>${percentage(parts[0][1])}</b></span>${icon('down')}</button>
      <div class="counter-title">Event share by protocol</div>
      <div class="stack">${parts.map(([,n],i)=>`<i style="width:${share(n)}%;background:${colors[i]}"></i>`).join('')}</div>
      <div id="mix-rows">${mix}</div>
    </div>
  </div>
  </section>
  <section class="desk" id="latest-readings" aria-label="Protocol activity">
    <div class="picker">
      <div class="picker-head"><h2>Latest readings</h2><span>UTC</span></div>
      <div role="tablist" aria-label="Latest readings">${buttons.join('')}</div>
      <p class="pick-foot">7D compares the last seven days with the previous seven.</p>
    </div>
    <div class="pane-list">${panels.join('')}</div>
  </section>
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
