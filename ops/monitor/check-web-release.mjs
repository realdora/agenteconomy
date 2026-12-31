// Run only after Dashboard publication. The existing monitor owns incident
// handling. This helper may warm public pages, never collect or send alerts.
import {readFileSync,appendFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {isDeepStrictEqual as same} from 'node:util'
import {readPage,view} from './bazaar-publication.mjs'

const dashboard='https://dashboard.agenteconomy.to'
const website='https://agenteconomy.to'
export async function inspectRelease(build,get=fetch){
  const read=async (url,stats=false)=>{
    const r=await get(url,{redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{'User-Agent':'AgentEconomy-Release-Verification/1.0'}})
    if(!r.ok)throw Error('Release check returned '+r.status)
    return stats?readPage(await r.text(),true):view(await r.json())
  }
  const expected=view(build)
  if(!expected||expected.invalid)throw Error('Invalid local Bazaar snapshot')
  const served=await read(dashboard+'/web-sources.json')
  if(!same(served,expected))return 'waiting-for-dashboard'
  const mirrors=await Promise.all([
    read(website+'/web-sources.json'),read(website+'/stats/how-many-services-accept-x402',true)
  ])
  return mirrors.every(item=>same(item,expected))?'current':'refresh'
}
if(import.meta.main){
  const build=JSON.parse(readFileSync(new URL('../../public/web-sources.json',import.meta.url)))
  const warm=process.argv.includes('--verify')
  let result
  for(const ms of warm?[0,4000,8000,16000]:[0,5000]){
    if(ms)await delay(ms)
    try{result=await inspectRelease(build)}catch{result='unavailable'}
    console.log('Bazaar publication check',result)
    if(result==='current'||(!warm&&result==='refresh'))break
  }
  if(!warm&&result==='refresh'&&process.env.GITHUB_OUTPUT)
    appendFileSync(process.env.GITHUB_OUTPUT,'refresh=yes\n')
  else if(result!=='current')
    console.warn('::warning::Publications have not converged. The independent monitor will recheck.')
}
