import {catalogCheck,collectDeclaration,collectCatalog} from './web-catalog.mjs'
import {validCatalog,dated,independentCatalog,reportedCatalog,validTotal} from './catalog-health.mjs'

const stamp=ms=>new Date(ms).toISOString()
const idOf=id=>/^[1-9]\d{0,19}$/.test(id)?{runId:String(id)}:{}
const attempts=n=>Number.isSafeInteger(n) && n>0?n:0
const evidence=['problem','shift','tail','reference','drift']
const details=check=>Object.fromEntries(evidence.filter(k=>check?.[k]!=null).map(k=>[k,check[k]]))
const sameRun=(a,b)=>a?.runId && a.runId===b?.runId
const riskKinds=['identity-change','invalid-format']
function risksFor(prior,last,problem,runId) {
  const risks={}
  for(const kind of riskKinds){
    if(prior?.risks?.[kind])risks[kind]=idOf(prior.risks[kind].runId)
    else if(prior?.problem===kind)risks[kind]=idOf(last?.runId)
    else if(problem===kind)risks[kind]=idOf(runId)
  }
  return Object.keys(risks).length?{risks}:{}
}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))

// One bounded attempt per UTC date, including its intra-walk checks and
// retries. On upgrade the old combined check also counts as today's attempt.
function priorScan(web) {
  const prior=web.x402CatalogCheck
  if(independentCatalog(prior))return prior.scan
  const at=prior?.checkedAt??web.x402Services?.asOf
  if(dated(at))return {startedAt:at,checkedAt:at,...idOf(prior?.runId),legacy:true}
}

// A hard ceiling also covers a stalled response body. Abort in-flight
// requests and prevent background retries after returning the other result.
async function bounded(ms,read) {
  const controller=new AbortController()
  let timer
  try {
    return await Promise.race([
      new Promise((_,reject)=>{
        timer=setTimeout(()=>{
          controller.abort()
          reject(Object.assign(Error('Bazaar deadline'),{problem:'unavailable'}))
        },ms)
      }),
      read(controller.signal)
    ])
  }finally{clearTimeout(timer)}
}

// Keep the last official observation's ORIGINAL timestamp on temporary errors.
// Never fall back to a walk's newer pagination.total in the independent format.
async function updateReport(prev,opts,started) {
  const {clock,runId,readTotal=collectDeclaration}=opts
  const prior=prev.x402CatalogCheck
  const old=reportedCatalog(prev)
  const diagnostics={requests:0,httpRetries:0,waitMs:0}
  const out={...idOf(runId),declaration:diagnostics}
  const wait=opts.wait??sleep
  try {
    const next=await bounded(30000,stop=>readTotal({...opts,stop,deadline:started+30000,diagnostics,
      wait:async ms=>{diagnostics.waitMs+=ms;await wait(ms)}}))
    if(!validTotal(next?.total) || !dated(next?.asOf) || Date.parse(next.asOf)>clock())
      out.reportProblem='invalid-format'
    else if(Date.parse(next.asOf)<started || (old && Date.parse(next.asOf)<Date.parse(old.asOf)))
      out.reportProblem='regression'
    else out.reported={total:next.total,asOf:next.asOf}
  } catch(e) {
    out.reportProblem=e?.problem==='invalid-format'?'invalid-format':'unavailable'
  }
  diagnostics.elapsedMs=Math.max(0,clock()-started)
  if(out.reportProblem){
    if(old)out.reported=old
    const n=attempts(prior?.missingReports)
    out.missingReports=sameRun(prior,out) && n?n:Math.min(Number.MAX_SAFE_INTEGER,n+1)
  }
  return out
}

async function updateDomains(prev,opts,started) {
  const {clock,runId,readDomains=collectCatalog,wait=sleep}=opts
  const prior=prev.x402CatalogCheck
  const last=priorScan(prev)
  const start=stamp(started)
  const base={...idOf(runId),startedAt:start}
  const old=prev.x402Services
  if(last && (sameRun(last,base) || (dated(last.startedAt) && last.startedAt.slice(0,10)>=start.slice(0,10)))) {
    return {snapshot:old,summary:{scan:last,...details(prior),...risksFor(prior,last),
      failedScans:attempts(prior?.failedScans)}}
  }

  const diagnostics={requests:0,httpRetries:0,waitMs:0,walks:[],difference:null}
  const budget=Math.min(240000,opts.scanBudgetMs??240000)
  const deadline=started+budget
  let next, error
  try {
    const cat=await bounded(budget,stop=>readDomains({...opts,stop,diagnostics,deadline,wait:async ms=>{
      if(stop.aborted || clock()+ms>=deadline)throw Object.assign(Error('Bazaar scan timeout'),{problem:'unavailable'})
      diagnostics.waitMs+=ms
      await wait(ms)
    }}))
    if(!validCatalog(cat) || !dated(cat.asOf) ||
       Date.parse(cat.asOf)<started || Date.parse(cat.asOf)>clock() ||
       (dated(old?.asOf) && Date.parse(cat.asOf)<Date.parse(old.asOf)))
      throw Object.assign(Error('Invalid scan evidence'),{problem:'invalid-format'})
    next=cat
  }catch(e){error=e?.problem?e:{problem:'invalid-format'}}
  const finished=clock(), checkedAt=stamp(finished)
  const scan={...base,checkedAt,elapsedMs:Math.max(0,finished-started),...diagnostics}
  if(next)return {snapshot:next,summary:{scan,failedScans:0}}
  const check=catalogCheck({failedScans:prior?.failedScans},{status:'rejected',reason:error},checkedAt,runId)
  const lastWalk=scan.walks.at(-1)
  scan.failurePhase??=lastWalk?.phase??'request'
  scan.failureOffset=Number.isSafeInteger(error?.offset)?error.offset:
    ['anchors','headRechecked','tailRechecked','emptyNext','boundary','head'].includes(scan.failurePhase)
      ?lastWalk?.offset??null:null
  const summary={scan,failedScans:check.failedScans,...details(check),...risksFor(prior,last,check.problem,runId)}
  return {snapshot:old,summary}
}

export async function collectBazaar(prev={},options={}) {
  const opts={clock:Date.now,...options}
  const started=opts.clock()
  // Results, time budgets and clocks are separate. A failed detailed scan
  // cannot replace, re-date or discard the lightweight official reading.
  const [report,domains]=await Promise.all([
    updateReport(prev,opts,started),updateDomains(prev,opts,started)
  ])
  return {x402CatalogCheck:{mode:'daily-v1',startedAt:stamp(started),checkedAt:stamp(opts.clock()),
      ...report,...domains.summary},
    ...(domains.snapshot?{x402Services:domains.snapshot}:{})}
}
