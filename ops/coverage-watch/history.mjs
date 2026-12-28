import {readFileSync} from 'node:fs'
import {normalize,classify} from './scope.mjs'

const read = file=>JSON.parse(readFileSync(new URL(file,import.meta.url)))
const initial=read('../audit/verification-20261214/supported.json')
const latest=read('./2026-12-28.json')
// Only the versioned allowlist can supply request destinations, never a response or prior artifact.
export const targets=latest.endpoints.map(({project,url})=>{
  const u=new URL(url)
  if(!initial.endpoints.some(e=>e.url===url&&e.project===project) || u.protocol!=='https:' ||
    u.username||u.password||u.port||u.search||u.hash||!u.pathname.endsWith('/supported'))
    throw Error('Unreviewed source '+project)
  return {project,url}
})
const identity=({project,role,address,network})=>[project,role,address,network].join('|')
const sourceKey=r=>r.url+'|'+identity(r)

function inspect(row){
  const disclosures=new Map(), partial=new Set()
  const add=(n,a,role)=>{
    const claim=normalize(n,a,role)
    if(!claim){partial.add(role);return}
    const item={project:row.project,url:row.url,...claim}
    disclosures.set(sourceKey(item),item)
  }
  if(row.http!==200)return {status:'unavailable',disclosures,partial}
  if(!row.signers || !Array.isArray(row.payers) ||
     typeof row.signers!=='object' || Array.isArray(row.signers))return {status:'invalid',disclosures,partial}
  for(const [network,addresses] of Object.entries(row.signers)){
    if(!Array.isArray(addresses)||!addresses.length){partial.add('signer');continue}
    for(const address of addresses)add(network,address,'signer')
  }
  for(const pair of row.payers){
    if(!Array.isArray(pair)||pair.length!==2){partial.add('feePayer');continue}
    add(pair[0],pair[1],'feePayer')
  }
  const status=partial.size?'partial':disclosures.size?'observed':'no-disclosures'
  return {status,disclosures,partial}
}

export function advance(prior,{observed,endpoints}){
  if(!Number.isFinite(Date.parse(observed)) || prior &&
    (prior.schema!==1 || !(Date.parse(prior.observed)<Date.parse(observed)))) throw Error('Invalid history order')
  const history=new Map((prior?.history??[]).map(r=>[sourceKey(r),{...r}]))
  const sources=[],changes=[]
  const seen=new Set()
  for(const row of endpoints){
    const {url,project,http}=row
    if(seen.has(url)||!targets.some(t=>t.url===url&&t.project===project)) throw Error('Unknown or duplicate source')
    seen.add(url)
    const {status,disclosures,partial}=inspect(row)
    const prev=prior?.sources.find(s=>s.url===url)
    sources.push({project,url,http,status,partial:[...partial],claims:disclosures.size,
      lastUsable: ['observed','partial','no-disclosures'].includes(status)?observed:prev?.lastUsable??null,
      previousStatus:prev?.status??null})
    const update=(record,change)=>changes.push({change,project,url,role:record.role,
      address:record.address,network:record.network,scope:record.scope})
    for(const [id,item] of disclosures){
      const earlier=history.get(id)
      if(!earlier)update(item,'first-observed')
      else if(earlier.absentSince)update(item,'reappeared')
      history.set(id,{...item,firstSeen:earlier?.firstSeen??observed,lastSeen:observed,
        state:'seen',absentSince:null,effectiveFrom:earlier?.effectiveFrom??null,
        effectiveUntil:earlier?.effectiveUntil??null,retirementReason:earlier?.retirementReason??null})
    }
    const groups=new Set([...disclosures.values()].map(r=>r.role+'|'+r.network))
    for(const [id,item] of history){
      if(item.url!==url||disclosures.has(id))continue
      // Absence from a list is a review signal only. Never infer deactivation on chain.
      if(!groups.has(item.role+'|'+item.network)||partial.has(item.role)){
        item.state='held'
      }else{
        if(!item.absentSince)update(item,'missing-from-list')
        item.absentSince??=observed
        item.state='missing-from-list'
      }
    }
  }
  if(seen.size!==targets.length)throw Error('Incomplete endpoint run')
  return {schema:1,observed,sources,history:[...history.values()],changes}
}
export function seed(){return advance(advance(null,initial),latest)}

export function matrix(state,tables){
  const items=new Map()
  for(const r of state.history){
    const id=identity(r)
    if(!items.has(id))items.set(id,{project:r.project,role:r.role,address:r.address,
      network:r.network,chain:r.chain,scope:r.scope,sources:[],membership:classify(r,tables)})
    items.get(id).sources.push({url:r.url,state:r.state,firstSeen:r.firstSeen,lastSeen:r.lastSeen})
  }
  return [...items.values()].map(r=>({...r,observed:r.sources.some(s=>s.state==='seen')}))
}
