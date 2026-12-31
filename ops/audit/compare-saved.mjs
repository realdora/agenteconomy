// Offline comparison only. Inputs are saved aggregates, never keys or transactions.
// A missing day is a gap. It never supplies zero or overwrites public history.
import {readFileSync} from 'node:fs'
import {isDeepStrictEqual as same} from 'node:util'
import {validCount,validDay} from '../../scripts/dune/x402-contract.mjs'
import {addDays} from '../../scripts/coverage/lib.mjs'

const chains='arbitrum arc avalanche_c base bnb celo ethereum monad polygon robinhood solana xlayer'.split(' ')
const registry='ink elysium mantle optimism arbitrum abstract xlayer taiko bnb robinhood ethereum monad arc tempo scroll megaeth base avalanche_c polygon celo gnosis'.split(' ')
const roster=(obj,keys)=>same(Object.keys(obj??{}).sort(),[...keys].sort())
function payments(day,core){
  const x=core?.sets?.x402
  if(!x||!roster(x.chains,chains)||x.missing?.length)return {status:'missing-sample'}
  if(core.day!==day||core.archive_errors?.length||x.reference?.definition_changed!==false||
     !x.reference.execution||x.untracked?.length||x.differences?.length)return {status:'review'}
  let total=0
  for(const name of chains){
    const row=x.chains[name]
    if(!validCount(row?.saved)||!validCount(row.raw)||row.saved!==row.comparable||
       !(row.state==='ok'&&row.raw===row.saved||
         name==='arc'&&row.state==='arc_self_transfer'&&row.raw>row.saved))return {status:'review'}
    total+=row.saved
  }
  if(!validCount(total)||total!==x.saved||total!==x.comparable)return {status:'review'}
  return {status:'matched',chains:chains.length,total}
}
function registrations(day,groups,data,ext){
  if(!roster(groups,registry))return {status:'missing-sample'}
  const primary=data.erc8004Registry,sources=ext.erc8004Sources
  const head=primary.daily.filter(r=>r.day===day)
  const daily=sources.daily.filter(r=>r.day===day)
  if(head.length>1||daily.length>1)return {status:'review'}
  if(!validDay(primary.asOf?.slice(0,10))||primary.asOf.slice(0,10)<=day||!head.length||
     !daily.length||!validDay(sources.asOf)||sources.asOf<day)return {status:'waiting-for-reference'}
  const seen=new Map(),ref=new Map()
  function put(map,n,c,s,count,owners){
    const key=JSON.stringify([n,c,s])
    if(map.has(key)||!validCount(count)||!validCount(owners)||owners>count||!count||
       typeof c!=='string'||!c||typeof s!=='string'||!s)throw Error('Invalid or duplicate group')
    map.set(key,[count,owners])
  }
  let total=0
  for(const name of registry){
    const group=groups[name]
    let sum=0
    for(const [contract,source,count,owners] of group.groups){
      put(seen,name,contract,source,count,owners)
      sum+=count
    }
    if(!validCount(sum)||sum!==group.total)return {status:'review'}
    if(name!=='xlayer')total+=group.total
  }
  for(const key of seen.keys())if(JSON.parse(key)[0]==='xlayer')seen.delete(key)
  for(const r of sources.recentRows)if(r.day===day)put(ref,r.chain,r.contract,r.source,r.registered,r.owners)
  if(!ref.size&&daily[0].total>0)return {status:'waiting-for-reference'}
  if(!same(seen,ref)||!validCount(total)||head[0].agents!==total||daily[0].total!==total)return {status:'review'}
  return {status:'matched',groups:seen.size,total,additionalXLayer:groups.xlayer.total}
}
export function compare({days},data,ext,from,to){
  if(!validDay(from)||!validDay(to)||to<from||Date.parse(to)-Date.parse(from)>366*86400000)throw Error('Invalid audit range')
  const rows=[]
  for(let day=from;day<=to;day=addDays(day,1)){
    const row=days?.[day]
    const x402Chains=payments(day,row?.core)
    const erc8004=registrations(day,row?.erc,data,ext)
    if(row?.core?.day && row.core.day!==day)throw Error('Mismatched audit day')
    const projects=row?.reports?.payments?.projects
    const detail=row?.solana?.matches_control===true||row?.alt?.matches===true
    const x402Projects=!projects||!projects.shadow?'missing-sample':!projects.saved?'waiting-for-reference':
      projects.state==='equal'&&same(projects.shadow,projects.saved)&&
      typeof projects.saved==='object'&&!Array.isArray(projects.saved)&&Object.keys(projects.saved).length>0&&
      Object.values(projects.saved).every(validCount)?'matched':'review'
    rows.push({day,x402Chains,erc8004,x402Projects,solanaDetail:detail?'control-matched':'unverified'})
  }
  return rows
}
if(import.meta.main){
  const [path,from,to]=process.argv.slice(2)
  const load=f=>JSON.parse(readFileSync(f))
  const raw=name=>load(new URL('../../public/'+name+'.json',import.meta.url))
  const rows=compare(load(path),raw('data'),raw('coverage-extensions'),from,to)
  console.log(JSON.stringify(rows,null,2))
  if(rows.some(r=>[r.x402Chains.status,r.erc8004.status,r.x402Projects].includes('review')))process.exitCode=1
}
