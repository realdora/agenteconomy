import test from 'node:test'
import assert from 'node:assert/strict'
import {compare} from './compare-saved.mjs'

const day='2026-12-29'
const entries=(s,f)=>Object.fromEntries(s.split(' ').map(k=>[k,f(k)]))
function fixture(){
  const chains=entries('arbitrum arc avalanche_c base bnb celo ethereum monad polygon robinhood solana xlayer',
    ()=>({state:'ok',raw:1,saved:1,comparable:1}))
  const erc=entries('ink elysium mantle optimism arbitrum abstract xlayer taiko bnb robinhood ethereum monad arc tempo scroll megaeth base avalanche_c polygon celo gnosis',
    ()=>({groups:[],total:0}))
  erc.base={total:10,groups:[['A','B',10,7]]}
  erc.xlayer={total:1,groups:[['A','B',1,1]]}
  const core={day,sets:{x402:{chains,reference:{execution:'example',definition_changed:false},saved:12,comparable:12}}}
  const source={day,chain:'base',contract:'A',source:'B',registered:10,owners:7}
  const primary={erc8004Registry:{asOf:'2026-12-30T00:00:00Z',daily:[{day,agents:10}]}}
  const ext={erc8004Sources:{asOf:day,daily:[{day,total:10}],recentRows:[source]}}
  const days={[day]:{core,erc}}
  return {chains,erc,source,primary,ext,days,run:()=>compare({days},primary,ext,day,'2026-12-30')}
}
test('a late reference can fill the comparison without inventing a missing day',()=>{
  const {run,primary}=fixture()
  assert.equal(run()[0].erc8004.additionalXLayer,1)
  assert.equal(run()[0].erc8004.total,10)
  assert.equal(run()[0].x402Chains.total,12)
  assert.equal(run()[0].x402Projects,'missing-sample')
  assert.equal(run()[1].x402Chains.status,'missing-sample')
  assert.equal(run()[1].erc8004.status,'missing-sample')
  primary.erc8004Registry.asOf=day
  assert.equal(run()[0].erc8004.status,'waiting-for-reference')
})
test('equal totals cannot hide a shifted chain, owner change, missing network or duplicate group',()=>{
  const {chains,source,erc,run}=fixture()
  chains.arc.saved=0;chains.base.saved=2
  assert.equal(run()[0].x402Chains.status,'review')
  source.owners++
  assert.equal(run()[0].erc8004.status,'review')
  delete chains.solana
  assert.equal(run()[0].x402Chains.status,'missing-sample')
  erc.base.groups.push(['A','B',10,7])
  assert.throws(run,/duplicate/)
})


test('invalid project values or mismatched dates are never evidence of a match',()=>{
  const {days,run}=fixture()
  const p={A:null}
  days[day].reports={payments:{projects:{state:'equal',saved:p,shadow:p}}}
  assert.equal(run()[0].x402Projects,'review')
  p.A=0
  assert.equal(run()[0].x402Projects,'matched')
  days[day].core.day='2026-12-28'
  assert.throws(run,/day/)
})
