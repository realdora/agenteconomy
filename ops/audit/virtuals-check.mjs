// Read saved snapshots only. Run after the web feed has already been published.
import {readFileSync} from 'node:fs'
import {acpWindow} from '../../scripts/coverage/acp.mjs'
import {addDays} from '../../scripts/coverage/lib.mjs'
import {validCount,validDay} from '../../scripts/dune/x402-contract.mjs'

export function compareSnapshots(web,ext,today){
  const platform=web?.virtuals?.platformJobs
  const chain=acpWindow(ext?.acpV2,ext?.runs?.acpV2)
  if(!validDay(today)||!chain||!validDay(platform?.through)||!Array.isArray(platform.daily)||
      chain.to>=today||platform.through>=today)throw Error('Invalid or unfinished ACP evidence')
  const official=new Map(),evm=new Map(chain.daily.map(d=>[d.day,d.completed]))
  for(const {day,increment} of platform.daily){
    if(!validDay(day)||day>platform.through||!validCount(increment)||official.has(day))
      throw Error('Invalid or duplicate Virtuals JOB delta')
    official.set(day,increment)
  }
  const to=platform.through<chain.to?platform.through:chain.to
  const current=to===addDays(today,-1)&&!web.virtuals.platformJobsUnavailable&&
    !web.staleSections?.includes('virtuals')
  const windows=[7,28].map(days=>{
    const from=addDays(to,1-days)
    const missing=[],differences=[]
    let reported=0,completed=0,peak=null
    for(let day=from;day<=to;day=addDays(day,1)){
      if(!official.has(day)||!evm.has(day)){
        missing.push({day,official:!official.has(day),evm:!evm.has(day)})
        continue
      }
      const a=official.get(day),b=evm.get(day)
      if(a!==b)differences.push({day,reported:a,completed:b})
      reported+=a
      completed+=b
      if(!peak||peak.completed<b)peak={day,completed:b}
    }
    const base={days,from,to,missing,differences}
    if(missing.length)return {...base,status:'incomplete'}
    if(!validCount(reported)||!validCount(completed))throw Error('Invalid ACP totals')
    return {...base,status:differences.length?'divergent':current?'matched':'lagging',
      reported,completed,peak:completed?{...peak,share:peak.completed/completed}:null}
  })
  return {platformThrough:platform.through,evmThrough:chain.to,current,windows}
}

if(import.meta.main){
  const load=name=>JSON.parse(readFileSync(new URL('../../public/'+name+'.json',import.meta.url)))
  const report=compareSnapshots(load('web-sources'),load('coverage-extensions'),new Date().toISOString().slice(0,10))
  for(const w of report.windows)if(w.status!=='matched')
    console.warn('::warning::ACP '+w.days+'d '+w.status+' through '+w.to+' · missing '+w.missing.length+' · differences '+w.differences.length)
  console.log(JSON.stringify(report,null,2))
}
