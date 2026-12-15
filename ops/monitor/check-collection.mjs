// Only for scheduled_day dispatches, inside the existing GitHub concurrency
// group. This step has no Dune key and makes one authenticated, read-only GET.
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {feedStatus,receiptStatus} from './schedule-guard.mjs'

const monitor='https://agenteconomy-data-monitor.facto-sync-worker.workers.dev'
const fail=reason=>{throw Error('Cloud collection blocked before Dune: '+reason)}

export async function checkCollection({env,data,fetcher=fetch,clock=Date.now}){
  if(env.GITHUB_WORKFLOW_REF!=='realdora/agenteconomy/.github/workflows/update-data.yml@refs/heads/main' ||
    env.GITHUB_EVENT_NAME!=='workflow_dispatch' || env.GITHUB_RUN_ATTEMPT!=='1')fail('unexpected workflow or retry')
  if(!env.MONITOR_TOKEN || env.DATA_MONITOR_URL?.replace(/\/$/,'')!==monitor)fail('monitor configuration')
  const start=Date.parse(env.SCHEDULED_DAY+'T03:17:00Z')
  const checkWindow=now=>{
    if(env.SCHEDULED_DAY!==new Date(now).toISOString().slice(0,10) ||
      !(now>=start && now<start+2*3600000))fail('expired or invalid UTC day')
  }
  checkWindow(clock())
  if(feedStatus(data,clock())!=='late')fail('current or partially refreshed data')
  const response=await fetcher(monitor+'/dune-receipts/status',{
    method:'GET',redirect:'error',headers:{Authorization:'Bearer '+env.MONITOR_TOKEN,'Cache-Control':'no-cache'},
    signal:AbortSignal.timeout(10000)
  })
  if(!response.ok)fail('receipt service unavailable')
  const ledger=await response.json()
  const now=clock()
  checkWindow(now)
  if(receiptStatus(ledger,now)!=='clear')fail('existing or unresolved receipt')
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  await checkCollection({env:process.env,data:JSON.parse(readFileSync(new URL('../../public/data.json',import.meta.url),'utf8'))})
  console.log('Scheduled day and execution receipts verified.')
}
