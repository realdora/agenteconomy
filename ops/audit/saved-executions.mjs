// Observe saved executions only. No Dune client, data writer or retry path.
import {readFileSync,appendFileSync} from 'node:fs'
import {RECEIPT_QUERIES} from '../monitor/dune-receipts.mjs'
import {queryCreditCap} from '../../scripts/dune/credit-policy.mjs'
import {validDay} from '../../scripts/dune/x402-contract.mjs'

const origin='https://agenteconomy-data-monitor.facto-sync-worker.workers.dev'
const unique=items=>new Set(items).size===items.length
const cost=n=>Number.isFinite(n)&&n>=0
const validID=id=>typeof id==='string'&&/^[A-Za-z0-9_-]+$/.test(id)

export function review(data,extensions,ledger,now=Date.now()){
  const today=new Date(now).toISOString().slice(0,10)
  const rows=[],ids=[],problems=[]
  const checked=Date.parse(ledger?.checkedAt)
  if(!Number.isFinite(checked)||Math.abs(checked-now)>120000)throw Error('Missing or stale monitoring receipt response')
  for(const [key,id] of Object.entries(RECEIPT_QUERIES)){
    const q=data?.meta?.queries?.[key]
    const records=ledger.queries?.[key]?.records
    if(!Array.isArray(records)||!q){problems.push(key+' evidence missing');continue}
    const matches=records.filter(r=>r.executionId===q.executionId)
    const saved=matches[0]
    const current=records.filter(r=>r.day===today)
    // Carry-forward is normal for the registry and weekly Olas. An older
    // publication cannot validate a new receipt still waiting for its commit.
    if(!validID(q.executionId)||q.queryId!==id||matches.length!==1||
       saved.queryId!==id||saved.queryKey!==key||!validDay(saved.day)||saved.day>today||
       saved.phase!=='completed'||!cost(saved.costCredits)||!cost(q.lastCostCredits)||
       Math.abs(saved.costCredits-q.lastCostCredits)>1e-6){
      problems.push(key+' published execution differs from receipt');continue
    }
    if(current.length>1)problems.push(key+' repeated daily receipt')
    if(saved.costCredits>queryCreditCap({key,id}))problems.push(key+' exceeded the normal credit cap')
    if(q.refreshHold)problems.push(key+' on hold')
    const waiting=current.some(r=>r.executionId!==q.executionId)
    ids.push(q.executionId)
    rows.push({key,day:saved.day,credits:saved.costCredits,source:'receipt',waiting})
  }
  for(const key of ['acpV2','erc8004Sources']){
    const q=extensions?.runs?.[key]
    if(!validID(q?.executionId)||!q.ok||!validDay(q.collectedDay)||q.collectedDay>today||
       !validDay(q.window?.start)||!validDay(q.window?.end)||q.window.end>=q.collectedDay||
       q.window.start>q.window.end||!cost(q.credits)){
      problems.push(key+' missing or invalid saved result');continue
    }
    ids.push(q.executionId)
    rows.push({key,day:q.collectedDay,credits:q.credits,source:'extension file',waiting:false})
  }
  if(!unique(ids))problems.push('Reused execution ID across outputs')
  return {today,rows,problems}
}

if(import.meta.main){
  const token=process.env.MONITOR_TOKEN
  if(!token||new URL(process.env.DATA_MONITOR_URL).origin!==origin)throw Error('Unexpected monitoring configuration')
  const response=await fetch(origin+'/dune-receipts/status',{
    headers:{authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(12000)})
  if(!response.ok)throw Error('Cannot read receipt status: HTTP '+response.status)
  const read=file=>JSON.parse(readFileSync(new URL('../../public/'+file+'.json',import.meta.url)))
  const report=review(read('data'),read('coverage-extensions'),await response.json())
  const lines=['## Saved execution review · '+report.today+' UTC',
    'Only the latest published executions are listed. Extension costs come from the saved file. This is not a billing statement.',
    '', '| Series | Last execution day | Recorded credits | Evidence |','|---|---|---:|---|',
    ...report.rows.map(r=>'| '+r.key+' | '+r.day+' | '+r.credits.toFixed(4)+' | '+r.source+(r.waiting?' (new receipt pending reconciliation)':'')+' |'),
    '',...report.problems.map(p=>'- '+p)]
  const summary=lines.join('\n')+'\n'
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary)
  console.log(summary)
  if(report.problems.length)process.exitCode=1
}
