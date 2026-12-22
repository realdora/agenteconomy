import {readFileSync} from 'node:fs'
import {icon} from './ui.mjs'
const disclosures=JSON.parse(readFileSync(new URL('./disclosures.json',import.meta.url)))
// Radar's API data has its own licence, so name it wherever the counts appear.
export const radarCredit='<p class="chart-sub">Weekly counts from <a href="https://radar.cloudflare.com/ai-insights" target="_blank" rel="noopener noreferrer">Cloudflare Radar</a>, licensed under <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noopener noreferrer">CC BY-NC 4.0</a>.</p>'

// Only reviewed, public fields. The dashboard and research site share this file.
export function commerceFeed() {
  return disclosures.map(({id,company,date,type,value,label,period,title,fact,limit,url}) =>
    ({id,company,date,type,value,label,period,title,fact,limit,url}))
}
const stamp=day=>new Date(day).toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'})
export function commercePage(sa,chart,esc){
  const checks=[['ucp','UCP'],['x402','x402'],['mpp','MPP'],['acp','ACP'],['ap2','AP2']]
  const weekly=sa.weekly||[]
  const data=weekly.map(({date,counts})=>({l:date,...Object.fromEntries(checks.map(([k])=>[k,counts[k]??null]))}))
  const fields=checks.filter(([k])=>data.some(d=>d[k]!=null)).map(([field,label])=>({field,label}))
  const entries=disclosures.map(e=>`<details class="disclosure" data-company="${esc(e.company)}">
    <summary><span class="org"><img src="/assets/org-${e.company.toLowerCase()}.svg" alt="">${esc(e.company)}</span>
      <span class="story">${esc(e.title)}</span><time datetime="${e.date}">${stamp(e.date)}</time>${icon('down',16)}</summary>
    <div><small>${esc(e.type)} · ${esc(e.period)}</small><p>${esc(e.fact)}</p><p>${esc(e.limit)}</p>
    <a target="_blank" rel="noopener noreferrer" href="${esc(e.url)}">Read the announcement ${icon('open',14)}</a></div>
  </details>`).join('')
  return `<p class="subtitle">Track commerce standards on the web and see what companies have reported.</p>
   ${fields.length?chart('Domains by standard','Cloudflare Radar · Weekly scans · A domain can expose more than one standard.',data,{fields,ranges:['8W','16W','ALL'],def:'ALL',line:true})+radarCredit:''}
   <section class="news-list"><div class="section-title"><h2>Company disclosures</h2>
   <select aria-label="Filter by company" id="company"><option value="">All companies</option>${[...new Set(disclosures.map(e=>e.company))].sort().map(c=>`<option>${esc(c)}</option>`).join('')}</select></div>
   <p class="chart-sub">Dated announcements · Figures cover different periods and can’t be added together.</p>
   <div class="card">${entries}</div></section>`
}

// Only expose a split on dates whose project groups reconcile to the daily total.
export function breakdown(x,chart){
 const groups=new Map(), totals=new Map(), daily=new Map(x.daily.map(d=>[d.day,d.txs]))
 for(const {day,project,txs} of x.recentFacilitators||[]){
   const counts=groups.get(day)||new Map()
   if(counts.has(project)||!Number.isSafeInteger(txs)||txs<0)return ''
   counts.set(project,txs);groups.set(day,counts)
   totals.set(project,(totals.get(project)||0)+txs)
 }
 const days=[...groups.keys()].sort()
 if(days.length<2||days.some((day,i)=>[...groups.get(day).values()].reduce((a,b)=>a+b,0)!==daily.get(day)||
    (i>0&&Date.parse(day)-Date.parse(days[i-1])!==86400000)))return ''
 const names=[...totals].sort((a,b)=>b[1]-a[1]).map(([k])=>k)
 const shown=names.slice(0,5), more=names.length>5
 const series=days.map(l=>{
   const counts=groups.get(l),parts=shown.map(n=>counts.get(n)||0)
   if(more)parts.push(daily.get(l)-parts.reduce((a,b)=>a+b,0))
   return {l,v:daily.get(l),parts}
 })
 return chart('Activity by facilitator','Daily x402 activity · Only dates with a verified breakdown',series,{stack:more?[...shown,'Other']:shown})
}
