import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {inspect,project,summarize} from './payai-solana.mjs'
import {compare} from './payai-solana-check.mjs'

const file=f=>readFileSync(new URL(f,import.meta.url))
const {solana:{address}}=JSON.parse(file('registry-observations.json'))
const mint='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const programId='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
const expected={signature:'mock-signature',slot:7,time:1796428800}
const leg=(to,units)=>({type:'transferChecked',info:{source:'src',destination:to,mint,tokenAmount:{amount:units,decimals:6}}})
const balance=(accountIndex,owner,units)=>({mint,accountIndex,owner,uiTokenAmount:{amount:units,decimals:6}})
function sample(){
  return {
    version:1,slot:7,blockTime:expected.time,
    transaction:{signatures:[expected.signature],message:{
      accountKeys:[address,'src','a','b'].map((pubkey,i)=>({pubkey,signer:i===0})),
      instructions:[{programId:'outer'}]}},
    meta:{err:null,
      preTokenBalances:[balance(1,'payer','10000'),balance(2,'first','1'),balance(3,'second','2')],
      postTokenBalances:[balance(2,'first','5001'),balance(3,'second','5002')],
      innerInstructions:[{index:0,instructions:[
        {programId,parsed:{type:'batch',info:{instructions:[leg('a','5000'),leg('b','5000')]}}},
        {programId,parsed:{type:'closeAccount',info:{account:'src'}}}
      ]}]}
  }
}
const analyze=tx=>inspect(project(tx),expected)
test('one committed signature may contain multiple nested transfers and a closed source',()=>{
  const row=analyze(sample())
  assert.equal(row.batch,2)
  assert.equal(row.inner,2)
  assert.equal(row.legs,2)
  assert.equal(row.creditedMicroUSDC,'10000')
  const s=summarize([row])
  assert.equal(s.multipleUSDC,1)
  assert.equal(s.transferSignatures,1)
  assert.equal(s.transferInstructions,2)
})
test('empty transfers, self transfers, zero amounts and shared owners remain separate',()=>{
  const tx=sample()
  tx.meta.postTokenBalances=structuredClone(tx.meta.preTokenBalances)
  tx.meta.innerInstructions=[]
  assert.equal(analyze(tx).legs,0)
  tx.transaction.message.instructions=[{programId,parsed:leg('src','100')},{programId,parsed:leg('a','0')}]
  const row=analyze(tx)
  assert.equal(row.zero,1)
  assert.equal(row.self,1)
  assert.equal(row.externalMicroUSDC,'0')
  const other=sample()
  other.meta.preTokenBalances[1].owner=other.meta.postTokenBalances[0].owner='payer'
  assert.equal(analyze(other).externalMicroUSDC,'5000')
})
test('fail on wrong signature, fee payer, failed transaction, unknown instructions or balance mismatch',()=>{
  for(const change of [
    t=>t.transaction.signatures[0]='wrong',t=>t.transaction.message.accountKeys[0].pubkey='wrong',
    t=>t.transaction.message.accountKeys[0].signer=false,t=>t.meta.err='failed',
    t=>t.meta.postTokenBalances[0].uiTokenAmount.amount='5002',
    t=>t.meta.innerInstructions[0].instructions[0].parsed.type='unhandled',
    t=>t.meta.innerInstructions.push(t.meta.innerInstructions[0]),
    t=>t.meta.innerInstructions[0].instructions.pop()
  ]){
    const t=sample()
    change(t)
    assert.throws(()=>analyze(t))
  }
})
test('diagnostic comparison rejects truncated results and detects same-total attribution swaps',()=>{
  const a=analyze(sample())
  const rows=[a,{...a,signature:'other',legs:1,batch:0,instructionMicroUSDC:'1'}]
  const run={sqlSHA256:createHash('sha256').update(file('payai-solana-review.sql')).digest('hex'),
    executionId:'0'.repeat(26),executedAt:'2026-12-12T10:00:00Z',state:'QUERY_STATE_COMPLETED',rowCount:2,
    result:{metadata:{total_row_count:2},rows:rows.map(r=>({day:r.day,tx_id:r.signature,transfer_rows:r.legs,
      usdc_rows:r.legs,missing_amounts:0,native_rows:0,lamports:'0',self_rows:0,zero_rows:0,usdc_units:r.instructionMicroUSDC}))}}
  assert.deepEqual(compare(run,rows).differences,[])
  const mixed=structuredClone(run)
  mixed.result.rows[0].transfer_rows++
  const check=compare(mixed,rows)
  assert.equal(check.nativeReview.length,1)
  assert.equal(check.days[0].transfer_rows,4)
  assert.equal(check.days[0].transfer_signatures,2)
  assert.equal(check.days[0].usdc_rows,3)
  const nativeRows=[{...a,systemTransfers:1,accountsCreated:1,transferLamports:'1950720'},rows[1]]
  const native=mixed.result.rows[0]
  native.native_rows=1
  native.lamports='1950720'
  assert.deepEqual(compare(mixed,nativeRows).nativeReview,[])
  native.lamports='1488440'
  assert.equal(compare(mixed,nativeRows).nativeReview.length,1)
  native.self_rows=1
  native.zero_rows=1
  assert.equal(compare(mixed,nativeRows).differences.length,1)
  for(const change of [
    r=>r.rowCount=1,r=>r.result.metadata.total_row_count=3,r=>r.next_offset=2,
    r=>r.result.rows[1].tx_id=a.signature,r=>r.result.rows[1].day='2026-12-06',
    r=>r.result.rows[1].usdc_units=1,r=>r.result.rows[1].missing_amounts=1,
    r=>r.sqlSHA256='unknown',r=>r.is_partial=true
  ]){
    const data=structuredClone(run)
    change(data)
    assert.throws(()=>compare(data,rows))
  }
  run.result.rows[0].tx_id='other'
  run.result.rows[1].tx_id=a.signature
  assert.equal(compare(run,rows).differences.length,2)
})

test('keep native transfers distinct from account creation and the network fee',()=>{
  const tx=sample()
  tx.meta.preBalances=[1000,0,0,0]
  tx.meta.postBalances=[690,0,100,200]
  tx.meta.fee=10
  const programId='11111111111111111111111111111111'
  tx.meta.innerInstructions[0].instructions.push(
    {programId,parsed:{type:'transfer',info:{source:address,destination:'a',lamports:100}}},
    {programId,parsed:{type:'createAccount',info:{source:address,newAccount:'b',lamports:200}}})
  const row=analyze(tx)
  assert.equal(row.systemTransfers,1)
  assert.equal(row.accountsCreated,1)
  assert.equal(row.transferLamports,'100')
  assert.equal(row.legs,2)
  tx.meta.postBalances[0]++
  assert.throws(()=>analyze(tx),/Native balance mismatch/)
})

test('keep mentions in the signature audit and exclude them from payer totals',()=>{
  const tx=sample()
  tx.transaction.message.accountKeys[0].pubkey='unrelated'
  tx.transaction.message.accountKeys.push({pubkey:address,signer:false})
  tx.transaction.message.instructions.push({programId:'11111111111111111111111111111111',
    parsed:{type:'transfer',info:{source:'unrelated',destination:address,lamports:1}}})
  tx.meta.preBalances=[1000,0,0,0,0]
  tx.meta.postBalances=[989,0,0,0,1]
  tx.meta.fee=10
  const mention=analyze(tx)
  assert.equal(mention.excluded,true)
  assert.equal(mention.targetSigner,false)
  assert.equal(mention.incomingLamports,'1')
  const stats=summarize([mention])
  assert.equal(stats.indexed,1)
  assert.equal(stats.excluded,1)
  assert.equal(stats.signatures,0)
  assert.equal(stats.transferInstructions,0)
})
