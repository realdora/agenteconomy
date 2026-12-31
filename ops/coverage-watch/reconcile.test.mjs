import test from 'node:test'
import assert from 'node:assert/strict'
import {comparePayai,evidenceReview} from './reconcile.mjs'
import {registries} from './scope.mjs'
import {seed,matrix} from './history.mjs'
import {mainnet,legacy} from '../../scripts/dune/payai-coverage.mjs'

const from='2026-12-24'
const sample=()=>{
  const record={confirmationStatus:'finalized',err:null,slot:44,blockTime:Date.parse(from)/1000}
  const mentions=['A','B','C','D'].map(s=>({...record,signature:s.repeat(86)}))
  const [a,b,c]=mentions.map(m=>m.signature+':44:')
  const base={day:from,signatures:3,bad_keys:0,unknown_legs:0}
  const rows=[{...base,tx_signer:mainnet,legs:3,zero_legs:1,self_legs:1,eligible:1,micro_usdc:'10000',
    audit_details:[a+'10000:1',b+'0:0:1:0:0:0:0:0:1:0:0:0',c+'0:0:1:0:0:0:0:0:0:1:0:0'].join(',')},
    {...base,tx_signer:legacy,legs:5,eligible:3}]
  return {mentions,rollup:{state:'QUERY_STATE_COMPLETED',result:{rows,metadata:{total_row_count:2}}},
    lookup:id=>({...record,meta:{err:null},transaction:{signatures:[id],message:{
      accountKeys:[{signer:true,pubkey:legacy},{signer:false,pubkey:mainnet}]}}}),
    from,through:from,cutoffs:{x402Daily:from,x402Chains:from,x402Cumulative:'2026-12-23'}}
}
test('distinct candidate signatures and frozen cutoffs are table specific',()=>{
  const v=comparePayai(sample())
  assert.deepEqual(v.totals,{eligible:1,zero:1,self:1,mentionOnly:1,micro:10000,combined:4})
  assert.deepEqual(v.deltas.x402Daily,{frozen:-1,unfrozen:0})
  assert.deepEqual(v.deltas.x402Cumulative,{frozen:0,unfrozen:1})
  assert.deepEqual(v.deltas.x402Chains,{frozen:1,unfrozen:0})
})
test('unmatched signatures require proof, incomplete and inconsistent evidence cannot change totals',()=>{
  for(const change of [
    x=>x.mentions.push(x.mentions[0]),x=>x.mentions[1].slot++,
    x=>x.rollup.is_partial=true,x=>x.rollup.result.rows[0].micro_usdc++,
    x=>x.rollup.result.rows[0].unknown_legs++,x=>x.lookup=()=>null,
    x=>x.rollup.result.rows.pop(),x=>x.rollup.result.rows[0].audit_details+=':0'
  ]){
    const x=sample()
    change(x)
    assert.throws(()=>comparePayai(x))
  }
})
test('an address already registered as xEcho never creates additional FluxA rows',()=>{
  const tables=registries(),claims={rows:matrix(seed(),tables)}
  const address=project=>claims.rows.find(x=>x.project===project&&x.scope==='mainnet'&&x.observed).address
  const tx={blockTime:Date.parse(from)/1000,meta:{err:null,innerInstructions:[]},
    transaction:{signatures:['example'],message:{accountKeys:[{pubkey:address('openfacilitator'),signer:true}],
    instructions:[{programId:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',parsed:{type:'transferChecked',
    info:{source:'src',destination:'dest',mint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
      tokenAmount:{amount:'1000000',decimals:6}}}}]}}}
  const base={receipts:[{from:address('fluxa'),hash:'0x'+'a'.repeat(64),success:1}]}
  const daily=[{period:from,project:'OpenFacilitator',added_txs:1}]
  const run=()=>evidenceReview(claims,[tx],base,daily,tables)
  assert.equal(run().fluxa.additional,0)
  assert.equal(run().openFacilitator[0].micro,1000000)
  daily[0].added_txs=0
  assert.throws(run,/Recheck daily/)
})
