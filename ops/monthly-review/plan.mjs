import {appendFileSync,readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const repo='realdora/agenteconomy'
const trial='feat/monthly-share-review-1219'
const read=path=>JSON.parse(readFileSync(path,'utf8'))

// The publisher waits eight complete UTC days. The early-month catch-up
// still belongs to the last eligible month, including at the year boundary.
export function target(catalog,pins,env,now=new Date()) {
  const preview=env.GITHUB_EVENT_NAME==='push'
  const branch=preview?trial:'main'
  if(env.GITHUB_REPOSITORY!==repo || env.GITHUB_REF!=='refs/heads/'+branch ||
    !['push','schedule','workflow_dispatch'].includes(env.GITHUB_EVENT_NAME) ||
    (env.GITHUB_EVENT_NAME!=='schedule' && (env.GITHUB_ACTOR!=='realdora'||env.GITHUB_TRIGGERING_ACTOR!=='realdora')))
    throw Error('Unapproved review context')
  const offset=now.getUTCDate()>=9?1:2
  const month=preview?'2026-11':new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-offset,1)).toISOString().slice(0,7)
  const entry=catalog.reports[month]
  if(!entry) {
    if(preview || now.getUTCDate()>=28 || now.getUTCDate()<9)throw Error('Missing eligible edition. Inspect the publisher without rerunning collection.')
    return {reason:'Waiting for the frozen edition'}
  }
  const edition=entry.revisions.at(-1), revision=edition?.revision
  if(edition?.month!==month || revision!==entry.revisions.length || !/^[0-9a-f]{40}$/.test(edition.source.commit) ||
    !(Date.parse(edition.publishedAt)<=now.getTime())) throw Error('Invalid frozen edition')
  if(!preview && pins[month+':'+revision]?.sourceCommit===edition.source.commit) return {reason:'Edition already approved'}
  const key='monthly-share-'+(preview?'preview-':'')+month+'-r'+revision
  return {key,preview,month,revision,branch,commit:edition.source.commit}
}

export async function receipt(plan,token,request=fetch) {
  async function exists(suffix) {
    const name=plan.key+'-'+suffix
    const response=await request('https://api.github.com/repos/'+repo+'/actions/artifacts?per_page=100&name='+name,{
      redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json'}
    })
    if(!response.ok) throw Error('Unable to verify previous delivery')
    const {artifacts,total_count}=await response.json()
    if(!Array.isArray(artifacts) || artifacts.length!==total_count)throw Error('Incomplete delivery history')
    return artifacts.some(a=>a.name===name && !a.expired && a.workflow_run?.head_branch===plan.branch &&
      a.workflow_run.head_repository_id===a.workflow_run.repository_id)
  }
  if(await exists('sent'))return 'Already delivered'
  if(await exists('claim'))throw Error('Prior delivery unresolved. Check Resend before allowing another attempt.')
  return null
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const plan=target(read('public/monthly-reports.json'),read('_website/content/report-spotlights.json'),process.env)
  const skip=plan.reason || await receipt(plan,process.env.GH_TOKEN)
  if(skip)console.log(skip)
  else {
    writeFileSync('plan.json',JSON.stringify(plan))
    writeFileSync('receipt.txt',plan.key+'\n')
    appendFileSync(process.env.GITHUB_OUTPUT,'month='+plan.month+'\nkey='+plan.key+'\n')
    console.log('Preparing '+plan.key)
  }
}
