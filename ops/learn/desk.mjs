// Read-only Learn planning. Only approved public endpoints are queried. No article
// URL discovered in a feed is ever requested. State stays in a workflow artifact.
import {readFileSync,writeFileSync,mkdirSync,appendFileSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {scan,health,readSource} from '../../scripts/commerce/watch.mjs'
import {sources} from '../../scripts/commerce/sources.mjs'
const read=path=>JSON.parse(readFileSync(path,'utf8'))
const day=86400000
const shift=(date,n)=>new Date(Date.parse(date)+n*day).toISOString().slice(0,10)
export const monday=date=>shift(date,-((new Date(date).getUTCDay()+6)%7))
const specs=[
  ['x402','x402-foundation/x402','commits?path=specs&per_page=1'],
  ['UCP','Universal-Commerce-Protocol/ucp','releases?per_page=5'],
  ['AP2','google-agentic-commerce/AP2','releases?per_page=5']
]
export async function standards(previous={},load=readSource,retry=false){
  const results={}
  for(const [name,repo,path] of specs){
    const old=previous[name]
    if(retry && old?.version && old.status!=='unavailable'){
      results[name]=old
      continue
    }
    try{
      const data=JSON.parse(await load({url:'https://api.github.com/repos/'+repo+'/'+path}))
      const commit=name==='x402'
      const item=commit?data[0]:data.find(r=>!r.draft&&!r.prerelease)
      const version=commit?item.sha:item.tag_name
      const time=commit?item.commit.committer.date:item.published_at
      if(!(commit?/^[a-f0-9]{40}$/:/^[a-zA-Z0-9._-]{1,70}$/).test(version)||!version||!Number.isFinite(Date.parse(time)))throw Error('unexpected version')
      const url='https://github.com/'+repo+(commit?'/commit/':'/releases/tag/')+version
      results[name]={version,url,date:time.slice(0,10),status:!old?.version?'baseline':old.version!==version?'changed':'unchanged'}
    }catch{results[name]={...old,status:'unavailable'}}
  }
  return results
}

export function signal(feed,asOf){
  const rows=feed.standardsAdoption?.weekly||[]
  const [a,b]=rows.slice(-2)
  if(!a||!b||feed.staleSections?.includes('standardsAdoption')||b.date>asOf||b.date<shift(asOf,-10)||
    shift(a.date,7)!==b.date||![a,b].every(r=>Number.isSafeInteger(r.scanned)&&r.scanned>0&&Number.isSafeInteger(r.counts?.ucp)&&r.counts.ucp>=0&&r.counts.ucp<=r.scanned))return null
  return [a,b].map(r=>r.date+' · '+r.counts.ucp.toLocaleString('en-US')+' / '+r.scanned.toLocaleString('en-US')+' ('+(100*r.counts.ucp/r.scanned).toFixed(2)+'%)').join(' → ')
}
export function plan(previous,today,scheduled){
  if(!scheduled||!previous||monday(previous.date)!==monday(today))return 'weekly'
  return previous.incomplete?'retry':'reuse'
}
export function leads(queue,feed){
  const used=new Set(feed.map(r=>r.url)), seen=new Set()
  const items=[]
  for(const r of [...queue].reverse()){
    const source=sources.find(s=>s.id===r.source)
    if(!source||seen.has(r.url))continue
    let url
    try{url=new URL(r.url)}catch{continue}
    if(url.origin!==new URL(source.url).origin||url.username||url.password||url.protocol!=='https:')continue
    if(source.type==='article'?source.url!==r.url:!source.path.test(url.pathname))continue
    if(used.has(r.url)&&r.kind!=='revision')continue
    seen.add(r.url)
    items.push({source:source.name,url:r.url,title:r.title,kind:r.kind,date:r.date,
      angle:r.kind==='revision'?'Check the original claim and add a dated correction if needed.':
        r.reason==='retail period'?'Compare referral traffic with completed orders for the same period.':
        'Identify who initiated, approved and completed the payment. Check whether this was a pilot.'})
  }
  return items
}
// One shared scan feeds both desks. Older leads stay available in the
// queue, while the weekly brief distinguishes first discovery from news.
export function weeklyLeads(items,asOf) {
  const start=monday(asOf)
  const inWindow=items.filter(r=>r.date>=start&&r.date<=asOf)
  return {
    added:inWindow.filter(r=>r.kind==='new'),
    revised:inWindow.filter(r=>r.kind==='revision'),
    baseline:inWindow.filter(r=>r.kind==='baseline')
  }
}

export function sourceHealth(commerce,asOf){
  const status=health(commerce)
  const failed=new Set(status.failed.map(f=>f.id))
  const start=monday(asOf)
  for(const {id} of sources){
    const checked=commerce.sources[id]?.lastSuccess
    if(!failed.has(id) && !(checked>=start && checked<=asOf)){
      status.failed.push({id,reason:'no-current-check'})
    }
  }
  return {...status,total:sources.length,failed:status.failed.filter(f=>sources.some(s=>s.id===f.id))}
}

export function discoveryInput(existing,mode,asOf){
  if(mode==='weekly')return {sources:existing.sources,queue:existing.queue}
  const current={...existing.sources}
  for(const entry of sourceHealth(existing,asOf).failed){
    if(entry.reason==='no-current-check')current[entry.id]={...current[entry.id],error:entry.reason}
  }
  return {...existing,sources:current}
}

function brief({data,feed,desk,items,mode}){
  const a=data.rows.filter(g=>g.status!=='current')
  const latest=signal(feed,data.asOf)
  const status=sourceHealth(desk.commerce,data.asOf)
  const week=weeklyLeads(items,data.asOf)
  const specs=Object.entries(desk.specs)
  const lines=[
    '# Learn editorial review · '+data.asOf,
    'Run mode **'+mode+'**. Draft leads only. No articles, data or website changes were published.',
    '## Check first',
    a.length+' guides due or due in the next seven days. '+data.flags.length+' disclosures differ from the frozen checkout study.',
    ...a.map(g=>'- '+g.id+' · '+g.status+' · '+g.due),
    ...data.flags.map(f=>'- '+f.kind+' disclosure · '+f.id.replace(/[^a-z0-9-]/gi,'').slice(0,48)),
    '## What deserves an explanation?',
    '- **Update the adoption guide** · Does a detected UCP profile mean the website completed a purchase?',
    latest?'  - [Cloudflare Radar](https://radar.cloudflare.com/ai-insights) · '+latest+'. Compare coverage before attributing a change to merchants.':'  - Withhold comparison until two recent, consecutive scans are verified.',
    '- **Potential new guide** · What is the difference between authorizing a purchase and settling it? Compare one consent record with a payment record. Check AP2 and x402 specifications before drafting.',
    '- **Research follow-up** · Can an AI-referred order be counted as an agent checkout? Only revisit the sample with new execution evidence or a comparable denominator.',
    '## Protocol desk',
    ...specs.map(([name,r])=>'- '+name+' · '+r.status+(r.url?' · [last verified '+r.date+']('+r.url+')':'')),
    'A repository edit may be documentation only. Verify the effect on readers before updating a guide.',
    '## Agentic commerce',
    [week.added.length+' new leads',week.revised.length+' revisions',week.baseline.length+' baseline items'].join(' · ')+' this week.',
    ...[...week.revised,...week.added].slice(0,8).map(r=>'- '+r.source+' · '+r.kind+' · '+r.date+' · '+r.angle),
    '## Company coverage',
    (status.total-status.failed.length)+'/'+status.total+' checks available. '+items.length+' deduplicated leads for review. The first scan is a baseline, not a list of new releases.',
    ...status.failed.map(s=>'- Source unavailable · '+s.id+' · '+s.reason),
    'See the attached review page, evidence links and source health. Review search demand privately. Keep personal queries and submissions out of this public repository.'
  ]
  return lines.join('\n\n')+'\n'
}

async function main(){
  const site=resolve(process.argv[2]||'_website')
  const {review}=await import(pathToFileURL(resolve(site,'scripts/review-learn.mjs')))
  const {renderQueue}=await import(pathToFileURL(resolve(site,'scripts/review-queue.mjs')))
  const asOf=new Date().toISOString().slice(0,10)
  const data=review({guides:read(site+'/content/learn.json'),study:read(site+'/content/checkout-2026-12.json'),feed:read('dashboard/disclosures.json'),asOf})
  const previous=existsSync('previous/state.json')?read('previous/state.json'):null
  const weeklyMode=plan(previous,asOf,process.env.GITHUB_EVENT_NAME==='schedule')
  const mode=weeklyMode==='reuse' && sourceHealth(previous.commerce,asOf).failed.length?'retry':weeklyMode
  const feed=read('public/web-sources.json')
  let desk=previous
  if(mode!=='reuse'){
    const existing=previous?.commerce??{}
    // A prior Thursday catch-up must not prevent the next Tuesday scan.
    const before=discoveryInput(existing,mode,asOf)
    const commerce=process.env.EXISTING_DISCOVERY==='1'
      ? read('ops/commerce-watch.json')
      : (await scan(before)).state
    const versions=await standards(previous?.specs,readSource,mode==='retry')
    const incomplete=sourceHealth(commerce,asOf).failed.length>0||commerce.date<monday(asOf)||Object.values(versions).some(s=>s.status==='unavailable')
    desk={date:asOf,commerce:{...commerce,queue:commerce.queue.slice(-300)},specs:versions,incomplete}
  }
  const items=leads(desk.commerce.queue,read('dashboard/disclosures.json'))
  const summary=brief({data,feed,desk,items,mode})
  const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  const week=weeklyLeads(items,asOf)
  const highlighted=new Set([...week.revised,...week.added])
  const notes=[...highlighted,...items.filter(r=>!highlighted.has(r))].map(r=>'<details><summary>'+safe(r.source)+' · '+safe(r.kind)+' · '+safe(r.date)+'</summary><a rel="noopener noreferrer" href="'+safe(r.url)+'">'+safe(r.title)+'</a><p>'+safe(r.angle)+'</p></details>').join('')
  mkdirSync('desk',{recursive:true})
  const write=(file,body)=>writeFileSync('desk/'+file,body)
  write('Learn.html',renderQueue(data).replace('</html>',()=>'<h2>选题线索 · 待核实</h2><p>baseline 表示首次发现的存量资料，new 表示新增，revision 表示原文有改动。先确认原文的日期、对象和统计单位。</p>'+notes+'</html>'))
  write('brief.md',summary)
  write('state.json',JSON.stringify(desk))
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary)
  console.log(mode,items.length,'candidates,',data.flags.length,'disclosure changes')
  if(desk.incomplete)console.log('::warning::Some editorial sources could not be verified. See the run summary.')
  if(data.flags.length||data.rows.some(g=>g.status!=='current'))console.log('::warning::Learn has items awaiting review.')
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main()
