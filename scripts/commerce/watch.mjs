import {createHash} from 'node:crypto'
import {existsSync, readFileSync, writeFileSync, renameSync, appendFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {sources,parseIndex,classify,articleText} from './sources.mjs'

const digest = value=>createHash('sha256').update(value).digest('hex')
const limit=2*1024*1024

// No cookies, API credentials or third-party redirects. The optional localized
// Stripe path is the only allowed redirect. Nothing from an index drives a fetch.
export async function readSource(source, get=fetch) {
  const signal=AbortSignal.timeout(14000)
  let url=source.url
  for(let i=0;i<2;i++){
    const response=await get(url,{redirect:'manual',signal,headers:{'User-Agent':'AgentEconomy/1.0 (+https://agenteconomy.to)'}})
    if(response.status>=300 && response.status<400) {
      await response.body?.cancel()
      const next=new URL(response.headers.get('location')??'',url)
      if(i || source.id!=='stripe' || next.origin!==new URL(url).origin || next.username || next.password ||
        !/^\/[a-z-]+\/newsroom\/news\/?$/.test(next.pathname))throw Error('redirect')
      url=next.origin+next.pathname
      continue
    }
    if(!response.ok){await response.body?.cancel();throw Error('http-'+response.status)}
    const chunks=[]
    let size=0
    for await(const part of response.body) {
      size+=part.byteLength
      if(size>limit)throw Error('size')
      chunks.push(part)
    }
    return Buffer.concat(chunks).toString('utf8')
  }
  throw Error('redirect')
}

function evaluate(source, body, previous, date) {
  const changes=[], items={...previous?.items}
  const article=source.type==='article'
  const entries=article ? [{url:source.url,title:source.name,detail:articleText(source,body)}] : parseIndex(source,body)
  if(previous?.listed>10 && entries.length<previous.listed/4)throw Error('partial-index')
  for(const entry of entries){
    const reason=article?'tracked disclosure':classify(entry)
    const key=digest(entry.url), old=items[key]
    if(!reason && !old)continue
    const fingerprint=digest(entry.title+'\n'+entry.detail)
    if(old===fingerprint)continue
    items[key]=fingerprint
    if(article&&!old)continue
    const kind=old?'revision':previous?.lastSuccess?'new':'baseline'
    changes.push({id:digest(entry.url+fingerprint).slice(0,20),date,source:source.id,kind,
      reason:reason||'changed wording',url:entry.url,title:entry.title,
      previous:old??null,fingerprint})
  }
  return {state:{lastSuccess:date,listed:entries.length,items},changes}
}

export async function scan(previous={},read=readSource,now=Date.now(),list=sources,calendarWeek=false,manualRetry=false) {
  const date=new Date(now).toISOString().slice(0,10)
  // The weekly schedule has a separate retry slot. Only a full
  // scan advances the weekly clock. Retry failed sources once on a later
  // UTC date or manually after a repair. Healthy pages are skipped.
  const dayCount=previous.date==null ? 7 : (Date.parse(date)-Date.parse(previous.date))/864e5
  if(!Number.isInteger(dayCount)||dayCount<0 || previous.retriedOn>date)
    throw Error('Invalid discovery date or clock moved backwards')
  // In CI a first check or a delayed Monday job can land midweek.
  // Resume on the next UTC Monday. Tuesday retries only the missed reads.
  const sinceMonday=(new Date(now).getUTCDay()+6)%7
  const full=dayCount>=7 || (calendarWeek && dayCount>sinceMonday)
  const due=full ? list : ((dayCount>0 || manualRetry) && !previous.retriedOn
    ? list.filter(s=>previous.sources?.[s.id]?.error) : [])
  if(!due.length)return {state:previous,delta:[],skipped:true}
  const state=full
    ? {version:2,date,sources:{},queue:[...previous.queue??[]]}
    : {...previous,version:2,retriedOn:date,sources:{...previous.sources},queue:[...previous.queue??[]]}
  const delta=[]
  // Sequential requests and a fixed registry put a hard upper bound on traffic.
  for(const source of due) {
    const prior=previous.sources?.[source.id]
    try {
      const {state:status,changes}=evaluate(source,await read(source),prior,date)
      state.sources[source.id]=status
      for(const row of changes) {
        if(state.queue.some(q=>q.id===row.id && q.date===date))continue
        state.queue.push(row)
        delta.push(row)
      }
    } catch (e) {
      const error=/^(?:http-\d{3}|size|layout|partial-index|redirect)$/.test(e.message)?e.message:'unavailable'
      state.sources[source.id]={...prior,error,failures:(prior?.failures??0)+1,firstFailure:prior?.firstFailure??date}
    }
  }
  return {state,delta,skipped:false}
}

export function health(state) {
  const sources=Object.entries(state.sources)
  return {date:state.date,total:sources.length,failed:sources.filter(([,s])=>s.error)
    .map(([id,s])=>({id,failures:s.failures,firstFailure:s.firstFailure,reason:s.error}))}
}

function save(file,doc) {
  writeFileSync(file+'.tmp',JSON.stringify(doc,null,2)+'\n')
  renameSync(file+'.tmp',file)
}

export function summary(state,delta) {
  const status=health(state)
  // Plain text only. Keep remote markup, titles and hyperlinks out of CI logs.
  return ['## Agentic commerce · '+(state.retriedOn ? 'retry '+state.retriedOn : 'weekly check '+state.date),
    (status.total-status.failed.length)+'/'+status.total+' sources healthy. '+delta.length+' review items. No automatic publication.',
    ...status.failed.map(s=>'- '+s.id+' · '+s.reason+' · failed checks: '+s.failures),
    ...delta.map(c=>'- '+c.source+' · '+c.kind+' · '+c.reason+' · '+c.id),
    'Review queue in ops/commerce-watch.json. Mastercard Business Intelligence covers featured research. Ant International coverage is partial.'].join('\n')+'\n'
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const ci=process.argv.includes('--workflow')
  if(ci && (process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REF!=='refs/heads/main'))throw Error('Requires trusted main workflow')
  const path=resolve(ci?'ops/commerce-watch.json':'.commerce-local.json')
  const initial=existsSync(path)?JSON.parse(readFileSync(path,'utf8')):{}
  const {state,delta,skipped}=await scan(initial,readSource,Date.now(),sources,ci,ci && process.env.GITHUB_EVENT_NAME==='workflow_dispatch')
  if(!skipped)save(path,state)
  if(ci && !skipped && process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary(state,delta))
  console.log(skipped?'Weekly check not due. No source requests.':summary(state,delta).replace('ops/commerce-watch.json',ci?'ops/commerce-watch.json':'.commerce-local.json'))
}
