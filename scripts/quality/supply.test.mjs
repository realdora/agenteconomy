import test from 'node:test'
import assert from 'node:assert/strict'
import {collectSupply, collectVirtuals} from './supply.mjs'
const now = '2026-12-17T22:00:00.000Z', old = '2026-12-15T00:00:00.000Z'
const options = get=>({get:async url=>{
  const result=await get(url)
  const chain=new URL(url).searchParams.get('filters[chain]')
  if (chain && result.meta && !result.data) return {...result,data:[{chain}]}
  return result
},clock:()=>Date.parse(now),sleep:async()=>{}})
const previous = {launchedAgents:100,acpRegisteredAgents:2,asOf:old,
  aggregates:{asOf:old,agentsScanned:2,totalJobs:18,successfulJobs:10,grossAgenticUsd:47}}
const total = n=>({meta:{pagination:{page:1,total:n}}})
const agent = id=>({id,totalJobCount:3,successfulJobCount:2,grossAgenticAmount:'1.51'})

test('official cursor reaches completion without Smithery, archive date survives subsequent scans',async()=>{
  let page=0
  const get=async url=>{
    assert.equal(new URL(url).hostname,'registry.modelcontextprotocol.io')
    const n=page++
    return {servers:Array.from({length:100},(_,i)=>({server:{name:'server-'+(100*n+i)}})),
      metadata:{count:100,nextCursor:page%10 ? 'cursor'+page : undefined}}
  }
  const first=await collectSupply({asOf:old,smitheryMcpServers:123},options(get))
  assert.equal(first.walk.exhausted,true)
  assert.equal(first.officialMcpServers,1000)
  assert.equal(first.smitheryAsOf,old)
  assert.equal(first.asOf,now)
  const next=await collectSupply(first,{...options(get),clock:()=>Date.parse(now)+86400000})
  assert.equal(next.smitheryAsOf,old)
  assert.equal(next.smitheryStatus,'historical')
  assert.equal((await collectSupply({},options(get))).smitheryMcpServers,undefined)
  await assert.rejects(collectSupply({},options(async()=>({servers:[]}))),/invalid page/)
})
test('unavailable ACP preserves timestamps while launches advance, including across repeat failures',async()=>{
  const opts=options(async url=>{
    if(url.includes('acpx.')) throw Error('unavailable')
    return total(40)
  })
  let r=await collectVirtuals(previous,opts)
  assert.equal(r.launchedAgents,120)
  assert.equal(r.launchedAsOf,now)
  assert.equal(r.acpAsOf,old)
  assert.deepEqual(r.staleParts,['registrations','aggregates'])
  r=await collectVirtuals(r,opts)
  assert.equal(r.acpAsOf,old)
  assert.equal(r.acpRegisteredAgents,2)
  assert.deepEqual(r.aggregates,previous.aggregates)
  const cold=await collectVirtuals(undefined,opts)
  assert.equal(cold.acpRegisteredAgents,undefined)
  assert.equal(cold.aggregates,undefined)
})
test('failed launch chain cannot publish a partial sum, ACP resumes independently',async()=>{
  const r=await collectVirtuals(previous,options(async url=>{
    if(url.includes('SOLANA')) return {}
    if(url.includes('fields')) return {...total(2),data:[agent(1),agent(2)]}
    return total(2)
  }))
  assert.deepEqual(r.staleParts,['launches'])
  assert.equal(r.launchedAgents,100)
  assert.equal(r.launchedAsOf,old)
  assert.equal(r.acpAsOf,now)
  assert.equal(r.aggregates.asOf,now)
  assert.equal(r.aggregates.totalJobs,6)
  assert.equal(r.aggregates.grossAgenticUsd,3)
})
test('a changing total, missing page, duplicate agent or missing measurement keeps the prior aggregate only',async()=>{
  for(const page of [{...total(4),data:[agent(1),agent(2)]},{...total(2),data:[agent(1)]},
    {...total(2),data:[agent(1),agent(1)]},{...total(2),data:[agent(1),{id:2}]}]){
    const r=await collectVirtuals(previous,options(async url=>url.includes('fields')?page:total(url.includes('filters')?40:2)))
    assert.equal(r.acpAsOf,now)
    assert.equal(r.launchedAsOf,now)
    assert.deepEqual(r.aggregates,previous.aggregates)
    assert.deepEqual(r.staleParts,['aggregates'])
  }
})
test('a fresh aggregate is reused without a second full walk',async()=>{
  const requests=[]
  const r=await collectVirtuals({...previous,aggregates:{...previous.aggregates,asOf:now}},
    options(async url=>{requests.push(url);return total(url.includes('filters')?40:2)}))
  assert.equal(requests.length,4)
  assert.equal(r.aggregates.totalJobs,18)
  assert.deepEqual(r.staleParts,[])
})
test('JOB is independent, ends yesterday, never freshens a failed directory and has a DNS cooldown',async()=>{
  const points=Array.from({length:10},(_,i)=>({timestamp:new Date(Date.parse('2026-12-08')+i*86400000).toISOString(),
    value:i===9?999:100+i}))
  let probes=0, metrics=0
  const opts={...options(async url=>{
    if(url.includes('acpx.')){probes++;throw Object.assign(Error('offline'),{cause:{code:'ENOTFOUND'}})}
    return total(40)
  }),getJobs:async()=>{metrics++;return {data:{datapoints:points}}}}
  const r=await collectVirtuals(previous,opts)
  assert.equal(r.platformJobs.through,'2026-12-16')
  assert.equal(r.platformJobs.last7,7)
  assert.equal(r.acpAsOf,old)
  assert.equal(r.aggregates.totalJobs,18)
  const next=await collectVirtuals(r,opts)
  assert.equal(next.launchedAsOf,now)
  assert.deepEqual([probes,metrics],[1,1])
  for(const mutate of [rows=>rows.splice(4,1),rows=>rows[3].value=1,rows=>rows[2]=rows[1],rows=>rows[2].value=null]){
    const rows=structuredClone(points)
    mutate(rows)
    const bad=await collectVirtuals(previous,{...opts,getJobs:async()=>({data:{datapoints:rows}})})
    assert.equal(bad.platformJobs,undefined)
    assert.equal(bad.platformJobsUnavailable,true)
  }
  const later=await collectVirtuals(next,{...opts,clock:()=>Date.parse(now)+86400000,getJobs:async()=>{throw Error('offline')}})
  assert.equal(later.platformJobs.asOf,now)
  assert.equal(later.platformJobsUnavailable,true)
  assert.equal(probes,6)
})

test('Virtuals retries the entire launch snapshot on one host and rejects mixed or malformed pages',async()=>{
  const counts={BASE:59873,SOLANA:618,ETH:2}
  const scan=(prev,fail)=>collectVirtuals(prev,{...options(null),get:async url=>{
    const u=new URL(url), chain=u.searchParams.get('filters[chain]')
    if(!chain) throw Error('directory offline')
    return fail(u.hostname,chain) ?? {...total(counts[chain]),data:[{chain}]}
  }})
  const base={...previous,launchedAgents:60493}
  const fallback=await scan(base,(host,chain)=>{
    if(host==='api.virtuals.io'){
      if(chain==='SOLANA')throw Error('HTTP 503')
      return {...total(59000),data:[{chain}]}
    }
  })
  assert.equal(fallback.launchHost,'api2.virtuals.io')
  assert.deepEqual(fallback.launchesByChain,counts)
  assert.equal(fallback.launchedAgents,60493)
  assert.deepEqual(fallback.staleParts,['registrations','aggregates'])
  let prior=fallback
  for(const failure of [()=>{throw Error('HTTP 503')},()=>{throw Error('timeout')},
      ()=>({...total(123),data:[{chain:'BASE'}]}),(_,chain)=>({...total(1),data:[{chain}]})]){
    const r=await scan(prior,failure)
    assert.equal(r.launchFailedScans,prior===fallback?1:2)
    assert.equal(r.launchedAgents,60493)
    assert.equal(r.launchedAsOf,prior.launchedAsOf)
    assert.deepEqual(r.launchesByChain,counts)
    prior=r
  }
  assert.equal(prior.launchProblem,'invalid')
  const good=await scan(prior,()=>{})
  assert.equal(good.launchFailedScans,0)
  assert.equal(good.launchHost,'api.virtuals.io')
  assert.equal(good.launchProblem,undefined)
})

test('a directory reset holds the previous registration count and does not walk false totals',async()=>{
  for (const n of [1,100000,undefined]) {
    const r=await collectVirtuals({...previous,acpRegisteredAgents:44684},options(async url=>
      url.includes('filters')?total(40):total(n)))
    assert.equal(r.directoryProblem,'invalid')
    assert.equal(r.acpAsOf,old)
    assert.equal(r.acpRegisteredAgents,44684)
    assert.deepEqual(r.aggregates,previous.aggregates)
    assert.equal(r.launchedAgents,120)
  }
})

test('null totals archive only the saved directory, then a complete walk restores the metric',async()=>{
  const scan=(prev,other)=>collectVirtuals(prev,options(async url=>url.includes('fields')
    ?{...total(2),data:[agent(1),other]}:total(url.includes('filters')?40:2)))
  const bad=await scan(previous,{...agent(2),totalJobCount:null,successfulJobCount:1127})
  assert.equal(bad.aggregateStatus,'historical')
  assert.equal(bad.aggregateProblem,'missing-fields')
  assert.deepEqual(bad.aggregates,previous.aggregates)
  assert.equal(bad.acpAsOf,now)
  const good=await scan(bad,agent(2))
  assert.equal(good.aggregateStatus,'verified')
  assert.equal(good.aggregateProblem,undefined)
  assert.equal(good.aggregates.totalJobs,6)
  assert.deepEqual(good.staleParts,[])
  const corrupt=await scan(previous,{...agent(2),totalJobCount:null,grossAgenticAmount:-1})
  assert.equal(corrupt.aggregateProblem,'unverified')
  const cold=await scan({}, {...agent(2),totalJobCount:null})
  assert.equal(cold.aggregateStatus,'unavailable')
  assert.equal(cold.aggregates,undefined)
})
