// Only GitHub runs the collector. This clock holds no Dune credentials.
import {completeX402Days} from './coverage.mjs'
import {validDay, x402ContractIssues} from '../../scripts/dune/x402-contract.mjs'
import {RECEIPT_QUERIES} from './dune-receipts.mjs'

export const guardCron = '17 6 * * *'
export const primaryCron = '17 3 * * *'
const api = 'https://api.github.com/repos/realdora/agenteconomy'
const workflow = '/actions/workflows/update-data.yml'
const file = '.github/workflows/update-data.yml'
export const reviewedWorkflow = '1eac1539c432b21401f47996ad70de314df4dde8'
// This definition has no GitHub cron. Never start the primary against the old cron.
export const primaryWorkflow = '14c1ef79d4583dbc8ef0eb4ecaad75948075bf56'
const day = ms => new Date(ms).toISOString().slice(0,10)
const DAY = 86400000
const requireEvidence = ok => { if (!ok) throw Error('Missing or inconsistent recovery evidence') }
const modes = ['observe','active','primary-observe','primary']
export const guardEnabled = env => modes.includes(env.DUNE_RECOVERY)
export const primaryClock = env => ['primary-observe','primary'].includes(env.DUNE_RECOVERY)

// Treat ambiguous or partial updates as an investigation, never a request to pay again.
export function feedStatus(data, now) {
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

export function receiptStatus(body,now) {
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

// Keep only known labels. Never persist URLs, response bodies, headers or errors.
class EvidenceFailure extends Error {
  constructor(stage, reason) {
    super('Schedule evidence unavailable')
    this.stage = stage
    this.reason = reason
  }
}
async function inspect(stage, read) {
  try { return await read() }
  catch (error) {
    if (error instanceof EvidenceFailure) throw error
    const reason = error?.name === 'TimeoutError' ? 'timeout' :
      error?.name === 'AbortError' ? 'aborted' :
      error instanceof SyntaxError ? 'invalid-json' :
      error instanceof TypeError ? 'read-error' : 'unverified'
    throw new EvidenceFailure(stage, reason)
  }
}

// One separate Durable Object serializes only these scheduled checks. Record
// the intention durably before sending. A lost response cannot cause a retry.
export async function recover({env,storage,scheduledTime,receipts,fetcher=fetch,clock=Date.now}) {
  if(!guardEnabled(env))return {status:'off'}
  const primary=primaryClock(env)
  const observe=['observe','primary-observe'].includes(env.DUNE_RECOVERY)
  const now=clock(), today=day(now)
  if(!Number.isFinite(scheduledTime) || day(scheduledTime)!==today ||
    new Date(scheduledTime).toISOString().slice(11,16)!==(primary?'03:17':'06:17') ||
    now<scheduledTime || now-scheduledTime>=30*60000)return {status:'outside-window'}
  const previous=await storage.get('guard')
  if(previous?.day>=today)return previous
  const save=async(status,runId,failure)=>{
    const record={day:today,at:new Date(clock()).toISOString(),mode:env.DUNE_RECOVERY,status,...(runId?{runId}:{})}
    if(failure instanceof EvidenceFailure)record.failure={stage:failure.stage,reason:failure.reason}
    await storage.put('guard',record)
    return record
  }
  const request=async (path,post=false,raw=false)=>{
    const r=await fetcher(api+path,{
      // On the pinned Workers compatibility date, 'error' throws before
      // sending. Do not follow redirects. Only explicit success codes pass.
      method:post?'POST':'GET',redirect:'manual',signal:AbortSignal.timeout(4500),
      headers:{'User-Agent':'AgentEconomy daily monitor','X-GitHub-Api-Version':'2026-03-10',
        Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json',
        ...(env.DUNE_RECOVERY_GITHUB_TOKEN?{Authorization:'Bearer '+env.DUNE_RECOVERY_GITHUB_TOKEN}:{}),
        'Cache-Control':'no-cache',...(post?{'Content-Type':'application/json'}:{})},
      ...(post?{body:JSON.stringify(primary?{ref:'main',inputs:{scheduled_day:today}}:{ref:'main'})}:{})
    })
    return r
  }
  const read=(stage,path,raw=false)=>inspect(stage,async()=>{
    const r=await request(path,false,raw)
    if(r.status!==200) {
      const rateLimited = r.status===429 || (r.status===403 && r.headers?.get('x-ratelimit-remaining')==='0')
      const code=Number.isInteger(r.status)&&r.status>=100&&r.status<=599?'http-'+r.status:'invalid-response'
      throw new EvidenceFailure(stage,rateLimited?'rate-limited':code)
    }
    return r.json()
  })
  try{
    if(!observe && !env.DUNE_RECOVERY_GITHUB_TOKEN)
      throw new EvidenceFailure('configuration','no-token')
    const data=await read('feed','/contents/public/data.json?ref=main',true)
    const health=await inspect('feed-validation',()=>feedStatus(data,clock()))
    if(health!=='late')return save(health)
    const [wf,blob]=await Promise.all([read('workflow',workflow),read('definition','/contents/'+file+'?ref=main')])
    if(wf?.state!=='active' || wf.path!==file || !Number.isSafeInteger(wf.id))
      throw new EvidenceFailure('workflow','unexpected-workflow')
    const pinned=primary?primaryWorkflow:reviewedWorkflow
    // Read-only rehearsals can also check the existing schedule before cutover.
    if(blob?.sha!==pinned && !(primary && observe && blob?.sha===reviewedWorkflow))
      throw new EvidenceFailure('definition','unreviewed')
    const since=encodeURIComponent('>='+day(now-7*DAY))
    const [runs,ledger]=await Promise.all([
      read('runs',workflow+'/runs?branch=main&per_page=100&created='+since),inspect('receipts',receipts)
    ])
    const activity=await inspect('run-validation',()=>runStatus(runs,wf.id,clock()))
    if(activity!=='missing')return save(activity)
    const spending=await inspect('receipt-validation',()=>receiptStatus(ledger,clock()))
    if(spending!=='clear')return save(spending)
    if(clock()-scheduledTime>=30*60000)throw new EvidenceFailure('clock','expired')
    if(observe)return save('would-dispatch')
  }catch(error){return save('check-failed',undefined,error)}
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

export function recoveryIssues(record,now,mode=record?.mode) {
  if(record?.day!==day(now) || record.mode!==mode)
    return [{id:'recovery.missing',detail:'未收到今日对应模式的调度记录，请核对 Cloudflare 定时器及 GitHub 运行记录。'}]
  if(record.status==='check-failed' && record.failure){
    const {stage,reason}=record.failure
    return [{id:'recovery.check-failed',detail:'调度检查在 '+stage+' 步骤未通过（'+reason+'）。未发起采集，请核对 GitHub 运行记录和采集回执。'}]
  }
  if(['check-failed','intent','unresolved','unknown','rejected'].includes(record.status))
    return [{id:'recovery.'+record.status,detail:'采集调度未通过或结果未确认（'+record.status+'）。请先核对 GitHub 与执行回执，系统不会重复发起。'}]
  return []
}

// A dispatch acknowledgement is not proof of collection. The independent
// daily check also verifies both published feeds and the ordinary job relay.
export function collectionIssues(record,event,data,now) {
  if(record?.day!==day(now) || record.mode!=='primary')return []
  const issues=[]
  if(record.status==='sent' && (!event || event.conclusion!=='success' ||
    (record.runId && record.runId!==event.id) || !(Date.parse(event.completedAt)>=Date.parse(record.at) &&
      Date.parse(event.completedAt)<=now))){
    issues.push({id:'recovery.unconfirmed',detail:'已发起今日采集，但还没有对应的成功回执。请核对 GitHub 任务和回调，勿重复运行。'})
  }
  if(['sent','already-ran','busy','has-receipts','partial','current'].includes(record.status)){
    let current=false
    try { current=feedStatus(data,now)==='current' } catch {}
    if(!current)issues.push({id:'recovery.incomplete',detail:'今日采集未能确认完整发布，请检查 x402 日表、分链日期和查询保护状态。不会再次发起付费查询。'})
  }
  return issues
}
