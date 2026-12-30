import {reportedCatalog,catalogErrors,agedReference} from '../scripts/quality/catalog-health.mjs'
import {icon} from './ui.mjs'

// A directory page can span several refresh windows, including archived sources.
export function supplyPage({w,observation,noteFor,esc,fmt}){
  const {virtuals:v={},agentSupply:m,solanaAgents:s,x402Services:x={}}=w
  const valid=n=>Number.isSafeInteger(n)&&n>=0
  function date(stamp){
    if(!Number.isFinite(Date.parse(stamp)))return '<span class="when">—</span>'
    const iso=stamp.slice(0,10)
    const label=new Date(iso).toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',
      ...(iso.slice(0,4)!==w.updatedAt.slice(0,4)?{year:'numeric'}:{})})
    return `<time datetime="${esc(iso)}" title="${esc(iso)} UTC">${esc(label)}</time>`
  }
  function record(id,name,unit,count,body,{limit='',extra=''}={}){
    const row=observation(id)
    const note=noteFor(id)
    const published=row && row.publication!=='withheld' && valid(count)
    const status=note?.label || (!published?'Unavailable':row.publication==='historical'?'Historical':'')
    const flags=[published&&limit,status].filter(Boolean).map(t=>`<em>${esc(t)}</em>`).join('')
    const description=published?body:id==='agentSupply'?'MCP pagination unverified. The full registry count is unavailable.':'No verified count is available.'
    return `<details class="record" data-source="${id}">
      <summary><span class="r-name">${name}</span><span class="r-unit">${unit}${flags}</span>
        ${date(row?.asOf)}<strong>${published?fmt(count):'—'}</strong>${icon('down')}</summary>
      <div class="explain">${note&&published?`<p>${esc(note.body)}</p>`:''}<p>${description}</p>${published?extra:''}</div>
    </details>`
  }
  function group(title,id,rows){
    return `<section class="book" id="${id}"><div class="supply-head"><h2>${title}</h2><span>Measure</span><span>Date</span><span>Count</span></div>${rows.join('')}</section>`
  }
  function breakdown(items,total){
    if(!items.length||items.some(([,n])=>!valid(n))||items.reduce((sum,[,n])=>sum+n,0)!==total)return ''
    return `<div class="splits">${items.map(([label,n])=>`<div><span>${esc(label)}</span><b>${fmt(n)}</b></div>`).join('')}</div>`
  }
  // The main row is the first-party declaration. Only the expanded domain
  // breakdown depends on our last usable walk, which can have an older date.
  function bazaar(){
    const report=reportedCatalog(w)
    const source=observation('x402Services')
    const domains=source && source.publication!=='withheld' && !catalogErrors(x).length &&
      typeof x.asOf==='string' && Number.isFinite(Date.parse(x.asOf))
    const stamp=iso=>{
      if(!iso.includes('T'))return date(iso)
      const t=new Date(iso)
      const day=t.toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',
        ...(iso.slice(0,4)!==w.updatedAt.slice(0,4)?{year:'numeric'}:{})})
      return `<time datetime="${esc(iso)}">${esc(day)} · ${t.toISOString().slice(11,16)} UTC</time>`
    }
    const share=x?.top2ListingSharePct??x?.top2SharePct
    const insight=domains&&!agedReference(w)&&Number.isFinite(share)&&share>=0&&share<=100?`<div class="insight">
      <div class="blocks" aria-hidden="true">${'<i class="full"></i>'.repeat(Math.round(share))}${'<i></i>'.repeat(100-Math.round(share))}</div>
      <p>Top two domains · <b>${fmt(share)}%</b> of listings</p></div>`:''
    return `<details class="record" id="listings" data-source="x402Services">
      <summary><span class="r-name">x402 Bazaar</span><span class="r-unit">Service listings${report?'':'<em>Unavailable</em>'}</span>
        ${date(report?.asOf)}<strong>${report?fmt(report.total):'—'}</strong>${icon('down')}</summary>
      <div class="explain">${report?`${w.x402CatalogCheck?.missingReports?'Last reported':'Reported'} by Coinbase · ${stamp(report.asOf)}`:'No current total from Coinbase.'}</div>
      ${domains?`<div class="catalog-domains"><div><p><b>${fmt(x.uniqueProviders)}</b> provider domains</p>
        <p>Domain scan · ${stamp(x.asOf)}</p></div>${insight}</div>`:''}
    </details>`
  }
  const agents=group('AI agents','agents',[
    record('virtuals','Virtuals','Agents launched',v.launchedAgents,
      'A launch does not show whether an agent is still running.',
      {extra:breakdown(Object.entries(v.launchesByChain||{}),v.launchedAgents)}),
    record('virtualsRegistrations','Virtuals ACP','Registered agents',v.acpRegisteredAgents,
      'An ACP registration records an agent joining the protocol. Job completions are tracked separately.',
      {extra:`<a class="detail-link" href="/virtuals-acp">View job activity ${icon('open')}</a>`}),
    record('solanaAgents','Solana','Registry accounts',s?.totalAccounts,
      'An agent can appear in more than one registry. The account count sets an upper bound on registrations.',
      {limit:'Upper bound',extra:breakdown((s?.registries||[]).map(r=>[r.label,r.accounts]),s?.totalAccounts)})
  ])
  const tools=group('Tools &amp; services','tools',[
    record('agentSupply','Official MCP Registry','Listed servers',m.officialMcpServers,
      'The registry scan counts each server name once, using its latest version. All statuses count.'),
    record('smithery','Smithery','Listed servers',m.smitheryMcpServers,
      'The last available Smithery snapshot includes servers that may also appear in the official registry.'),
    bazaar()
  ])
  return `<p class="supply-note">Counts can overlap. Registrations and listings don’t measure active use.</p>
    ${agents}${tools}`
}
