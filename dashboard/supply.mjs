import {icon} from './ui.mjs'
import {protocolMark} from './marks.mjs'

// A directory page can span several refresh windows, including archived sources.
export function supplyPage({w,observation,noteFor,esc,fmt}){
  const {virtuals:v={},agentSupply:m,solanaAgents:s,x402Services:x}=w
  const valid=n=>Number.isSafeInteger(n)&&n>=0
  function date(id){
    const stamp=observation(id)?.asOf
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
        ${date(id)}<strong>${published?fmt(count):'—'}</strong>${icon('down')}</summary>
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
    record('x402Services','x402 Bazaar','Provider domains',x.uniqueProviders,
      'We group listings by host. One operator can use several domains, and a single domain can list many services.',
      {extra:`<a class="detail-link" href="#listings">See listing details ${icon('down')}</a>`})
  ])
  const share=x.top2ListingSharePct??x.top2SharePct
  const insight=Number.isFinite(share)&&share>=0&&share<=100?`<div class="insight">
    <div class="blocks" aria-hidden="true">${'<i class="full"></i>'.repeat(Math.round(share))}${'<i></i>'.repeat(100-Math.round(share))}</div>
    <p>The top two hosts account for about <b>${fmt(share)}%</b> of listings.</p></div>`:''
  const notes=[]
  if(observation('x402Services').freshness==='review')
    notes.push('Bazaar refresh incomplete. Provider and listing counts use the previous snapshot from '+esc(x.asOf.slice(0,10))+' UTC.')
  if(x.duplicateListings)notes.push(`The API returned ${fmt(x.returnedListings)} rows. Repeated listings were counted once.`)
  if(x.unreturnedListings)notes.push(`The API reported ${fmt(x.reportedTotal)} listings. We excluded ${fmt(x.unreturnedListings)} that the directory did not return.`)
  return `<p class="supply-note">Counts can overlap. Registrations and listings don’t measure active use.</p>
    ${agents}${tools}
    <section class="feature" id="listings"><div class="statement">
      <div class="eyebrow">${protocolMark('x402')} x402 Bazaar · ${date('x402Services')}</div>
      <h2><strong>${fmt(x.totalListings)}</strong> <em>listings</em></h2>
      <p>on <b>${fmt(x.uniqueProviders)}</b> provider domains</p>
      ${notes.map(text=>`<p class="reading-status">${text}</p>`).join('')}
    </div>${insight}</section>`
}
