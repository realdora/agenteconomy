import test from 'node:test'
import assert from 'node:assert/strict'
import {addDays} from '../../coverage/lib.mjs'
import {metrics} from './metrics.mjs'

const end='2026-12-10',asOf='2026-12-11',evidence='test-only'
const days=Array.from({length:30},(_,i)=>addDays(end,i-29))
const series=rows=>({days,rows,evidence})
const addr=n=>'0x'+String(n).padStart(40,'0')
const sale=(id,d,n,receiver=2)=>({hash:'0x'+String(id).padStart(64,'0'),chainId:8453,src:addr(1),dst:addr(receiver),
  day:days[d],microUSDC:String(n),classification:'verified-x402-sale',asset:'USDC',evidence})
const sample=()=>series([sale(1,0,1),sale(2,0,3),sale(3,1,4),sale(4,1,10,3)])
const listing=(host,protocol,d)=>({host,protocol,day:days[d],receiver:addr(2),chainId:8453,evidence})
test('repeat pairs require separate dates, exact median and receiver concentration',()=>{
  const payments=sample(),m=metrics({end,asOf,payments})
  assert.equal(m.activePayingWallets,1)
  assert.equal(m.activeSellers,2)
  assert.deepEqual(m.repeatPurchaseRate,{numerator:1,denominator:2,pct:50})
  assert.equal(m.medianPaymentMicroUSDC,'3.5')
  assert.deepEqual(m.revenueConcentration,{topMicroUSDC:'18',totalMicroUSDC:'18'})
  payments.rows=Array.from({length:11},(_,i)=>sale(i+1,0,i+1,i+2))
  assert.deepEqual(metrics({end,asOf,payments}).revenueConcentration,{topMicroUSDC:'65',totalMicroUSDC:'66'})
})
test('a shared receiver is not assigned to a service, protocol overlap is by host',()=>{
  const hosts={x402:series([listing('a.test','x402',0),listing('b.test','x402',0),listing('a.test','x402',1)]),
    mpp:series([listing('a.test','mpp',1)])}
  const m=metrics({end,asOf,hosts,payments:sample()})
  assert.deepEqual(m.paidServiceHosts,{confirmed:1,ambiguous:2,unmatched:1})
  assert.equal(m.crossProtocolAdoption.pct,50)
})
test('protocol gaps are unknown, an observed empty directory is distinct',()=>{
  const x402=series([listing('a.test','x402',0)])
  const run=hosts=>metrics({end,asOf,hosts,payments:sample()})
  const gap={...series([]),days:days.slice(1)}
  for(const mpp of [undefined,gap]){
    const result=run({x402,mpp})
    assert.equal(result.crossProtocolAdoption,null)
    assert.equal(result.paidServiceHosts.confirmed,1)
  }
  assert.equal(run({x402:gap,mpp:series([])}).paidServiceHosts,null)
  assert.equal(run({x402:gap,mpp:series([])}).crossProtocolAdoption,null)
  assert.deepEqual(run({x402,mpp:series([])}).crossProtocolAdoption,{numerator:0,denominator:1,pct:0})
  assert.equal(run({x402:series([]),mpp:series([])}).crossProtocolAdoption,null)
  assert.throws(()=>run({x402,mpp:x402}))
  assert.throws(()=>run({x402,mpp:{...series([]),evidence:''}}))
})
test('incomplete windows withhold results and confirmed empty days differ from gaps',()=>{
  const jobs=series([{day:end,chain:'base',completed:4}])
  assert.equal(metrics({end,asOf,jobs}).completedAgentJobs,4)
  assert.equal(metrics({end,asOf,jobs:{...jobs,days:days.slice(1)}}).completedAgentJobs,null)
  assert.equal(metrics({end,asOf,payments:series([])}).activePayingWallets,0)
  assert.equal(metrics({end,asOf}).activePayingWallets,null)
  assert.throws(()=>metrics({end,asOf:end}))
  assert.throws(()=>metrics({end,asOf,jobs:series([...jobs.rows,...jobs.rows])}))
})
test('only evidenced sales, reject duplicates, self transfers, zero and mixed assets',()=>{
  for(const patch of [{dst:addr(1)},{dst:addr(0)},{hash:sale(2,0,3).hash},{asset:'USDT'},
      {classification:'single'},{microUSDC:'0'},{evidence:''},{chainId:1}]){
    const payments=sample()
    Object.assign(payments.rows[0],patch)
    assert.throws(()=>metrics({end,asOf,payments}))
  }
})
test('feedback on day 30 is included, day 31 is late, inference excludes other apps',()=>{
  const cohort=days.map(d=>addDays(d,-29))
  const registrations={evidence,days:cohort,feedbackThrough:end,
    rows:[29,30].map((n,i)=>({agent:'base/'+i,day:cohort[i],liveFeedbackDays:[addDays(cohort[i],n)],evidence}))}
  const inference=series([true,false].map((isAgent,i)=>({day:end,app:'app'+i,isAgent,tokens:500,evidence})))
  const out=metrics({end,asOf,registrations,inference})
  assert.equal(out.agentActivationRate.pct,50)
  assert.equal(out.agentApplicationInferenceTokens,'500')
  registrations.feedbackThrough=addDays(end,-1)
  assert.equal(metrics({end,asOf,registrations}).agentActivationRate,null)
})

import {bazaarPage} from './bazaar.mjs'
test('Bazaar excludes other schemes and chains, strips URLs and preserves shared receivers',()=>{
  const a={network:'eip155:8453',scheme:'exact',asset:'0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',payTo:addr(2)}
  const items=['a.test','b.test'].map(host=>({resource:'https://'+host+'/private?do-not-keep',
    accepts:[a,a,{...a,scheme:'upto'},{...a,network:'eip155:1'}]}))
  const page={items,pagination:{limit:2,offset:0,total:3}}
  const result=bazaarPage(page,end)
  assert.equal(result.summary.sharedReceivers,1)
  assert.equal(result.summary.singlePageCoversCatalog,false)
  assert.equal(result.summary.offers,4)
  assert.equal(result.rows.length,2)
  assert(!JSON.stringify(result).includes('do-not-keep'))
  assert.throws(()=>bazaarPage({...page,items:items.slice(1)},end))
})
