// Scheduled-only rescue for a missing GitHub trigger. No Dune client or keys.
import {completeX402Days} from './coverage.mjs'
import {validDay, x402ContractIssues} from '../../scripts/dune/x402-contract.mjs'
import {RECEIPT_QUERIES} from './dune-receipts.mjs'

export const guardCron = '17 6 * * *'
const api = 'https://api.github.com/repos/realdora/agenteconomy'
const workflow = '/actions/workflows/update-data.yml'
const file = '.github/workflows/update-data.yml'
export const reviewedWorkflow = '1eac1539c432b21401f47996ad70de314df4dde8'
const day = ms => new Date(ms).toISOString().slice(0,10)
const DAY = 86400000
const requireEvidence = ok => { if (!ok) throw Error('Missing or inconsistent recovery evidence') }
const modes = ['observe','active']
export const guardEnabled = env => modes.includes(env.DUNE_RECOVERY)

// Treat ambiguous or partial updates as an investigation, never a request to pay again.
function feedStatus(data, now) {
  requireEvidence(x402ContractIssues(data).length===0)
  const queries=data.meta.queries
  for(const key of Object.keys(RECEIPT_QUERIES)) {
    const q=queries[key]
    requireEvidence(q?.executionId && Date.parse(q.executedAt)<=now && !q.refreshHold)
  }
  const last=completeX402Days(data,now).at(-1)?.day
  const chains=data.x402.chainsAsOf
  requireEvidence(validDay(last) && Date.parse(chains)<Date.parse(day(now)) &&
    validDay(chains?.slice(0,10)) && data.x402.chains?.length)
  const yesterday=day(now-DAY)
  if(last===yesterday && chains.slice(0,10)===yesterday)return 'current'
  if(last===yesterday || chains.slice(0,10)===yesterday ||
    Object.values(queries).some(q=>Date.parse(q.executedAt)>=Date.parse(day(now))))return 'partial'
  return 'late'
}

function runStatus(payload,wid,now) {
  const runs=payload.workflow_runs
  requireEvidence(Array.isArray(runs) && runs.length>0 && runs.length===payload.total_count)
  for(const r of runs) {
    requireEvidence(Number.isSafeInteger(r.id) && r.id>0 && r.workflow_id===wid &&
      r.head_branch==='main' && Date.parse(r.created_at)<=now && r.status)
    if(r.status!=='completed')return 'busy'
    requireEvidence(r.conclusion && Date.parse(r.created_at)<=Date.parse(r.updated_at) && Date.parse(r.updated_at)<=now)
    if(Date.parse(r.updated_at)>=Date.parse(day(now)))return 'already-ran'
  }
  const latest=runs.reduce((a,b)=>Date.parse(a.updated_at)>Date.parse(b.updated_at)?a:b)
  requireEvidence(latest.conclusion==='success')
  return 'missing'
}

function receiptStatus(body,now) {
  const delta=now-Date.parse(body.checkedAt)
  requireEvidence(delta>=-5000 && delta<60000)
  for(const [key,id] of Object.entries(RECEIPT_QUERIES)) {
    const records=body.queries?.[key]?.records
    requireEvidence(Array.isArray(records) && records.length)
    for(const r of records){
      requireEvidence(r.queryKey===key && r.queryId===id && validDay(r.day) && r.day<=day(now))
      if(!['completed','failed','partial','cancelled'].includes(r.phase))return 'unresolved'
      if(r.day===day(now))return 'has-receipts'
    }
  }
  return 'clear'
}

// One separate Durable Object serializes only these scheduled checks. Record
// the intention durably before sending. A lost response cannot cause a retry.
export async function recover({env,storage,scheduledTime,receipts,fetcher=fetch,clock=Date.now}) {
  if(!guardEnabled(env))return {status:'off'}
  const now=clock(), today=day(now)
  if(!Number.isFinite(scheduledTime) || day(scheduledTime)!==today ||
    new Date(scheduledTime).toISOString().slice(11,16)!=='06:17' ||
    now<scheduledTime || now-scheduledTime>=30*60000)return {status:'outside-window'}
  const previous=await storage.get('guard')
  if(previous?.day>=today)return previous
  const save=async(status,runId)=>{
    const record={day:today,at:new Date(clock()).toISOString(),mode:env.DUNE_RECOVERY,status,...(runId?{runId}:{})}
    await storage.put('guard',record)
    return record
  }
  const request=async (path,post=false,raw=false)=>{
    const r=await fetcher(api+path,{
      method:post?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(4500),
      headers:{'User-Agent':'AgentEconomy daily monitor','X-GitHub-Api-Version':'2026-03-10',
        Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json',
        ...(env.DUNE_RECOVERY_GITHUB_TOKEN?{Authorization:'Bearer '+env.DUNE_RECOVERY_GITHUB_TOKEN}:{}),
        'Cache-Control':'no-cache',...(post?{'Content-Type':'application/json'}:{})},
      ...(post?{body:JSON.stringify({ref:'main'})}:{})
    })
    if(post)return r
    requireEvidence(r.status===200)
    return r.json()
  }
  try{
    requireEvidence(env.DUNE_RECOVERY==='observe' || env.DUNE_RECOVERY_GITHUB_TOKEN)
    const data=await request('/contents/public/data.json?ref=main',false,true)
    const health=feedStatus(data,clock())
    if(health!=='late')return save(health)
    const [wf,blob]=await Promise.all([request(workflow),request('/contents/'+file+'?ref=main')])
    requireEvidence(wf.state==='active' && wf.path===file && Number.isSafeInteger(wf.id) && blob.sha===reviewedWorkflow)
    const since=encodeURIComponent('>='+day(now-7*DAY))
    const [runs,ledger]=await Promise.all([
      request(workflow+'/runs?branch=main&per_page=100&created='+since),receipts()
    ])
    const activity=runStatus(runs,wf.id,clock())
    if(activity!=='missing')return save(activity)
    const spending=receiptStatus(ledger,clock())
    if(spending!=='clear')return save(spending)
    if(env.DUNE_RECOVERY==='observe')return save('would-dispatch')
    requireEvidence(clock()-scheduledTime<30*60000)
  }catch{return save('check-failed')}
  await save('intent')
  try {
    const response=await request(workflow+'/dispatches',true)
    if(response.status===204)return save('sent')
    if(response.status===200){
      const id=(await response.json()).workflow_run_id
      if(Number.isSafeInteger(id) && id>0)return save('sent',id)
    }
    return save(response.status>=400 && response.status<500?'rejected':'unknown')
  }catch{return save('unknown')}
}

export function recoveryIssues(record,now) {
  if(record?.day!==day(now))return [{id:'recovery.missing',detail:'未收到今日自动补跑检查结果，请核对定时器及 GitHub 运行记录。'}]
  if(['check-failed','intent','unresolved','unknown','rejected'].includes(record.status))
    return [{id:'recovery.'+record.status,detail:'自动补跑检查未通过或结果未确认（'+record.status+'）。请先核对 GitHub 与执行回执，系统不会重复发起。'}]
  return []
}
