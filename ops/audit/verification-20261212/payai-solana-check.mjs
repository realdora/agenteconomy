// Offline only. Optional input is an archived diagnostic with result.metadata.total_row_count preserved.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {evidence,replay} from './payai-solana.mjs'

const read=f=>readFileSync(new URL(f,import.meta.url))
const sql=read('payai-solana-review.sql')
const hash=createHash('sha256').update(sql).digest('hex')
const count=n=>Number.isSafeInteger(n)&&n>=0

export function compare(run,rows){
  assert.equal(run.sqlSHA256,hash)
  assert.equal(run.state,'QUERY_STATE_COMPLETED')
  assert.match(run.executionId,/^[0-9A-HJKMNP-TV-Z]{26}$/)
  assert.ok(Number.isFinite(Date.parse(run.executedAt))&&Date.parse(run.executedAt)>=1797033600000)
  assert.ok(!run.is_partial&&!run.next_uri&&!run.next_offset)
  const {result}=run
  assert.ok(Array.isArray(result.rows)&&result.rows.length>0)
  assert.equal(result.rows.length,run.rowCount)
  assert.equal(result.metadata.total_row_count,run.rowCount)
  const index=new Map(rows.map(r=>[r.signature,r]))
  const byId=new Map()
  for(const item of result.rows){
    const {day,tx_id:id,transfer_rows:n,usdc_rows:u,missing_amounts:missing,usdc_units:units}=item
    assert.ok(!byId.has(id),'Duplicate signature')
    assert.ok(index.has(id)&&index.get(id).day===day,'Unknown or misdated signature')
    assert.ok(count(n)&&n>0&&count(u)&&u<=n&&missing===0)
    const {self_rows:self,zero_rows:zero,native_rows:native,lamports}=item
    assert.ok(count(self)&&self<=u&&count(zero)&&zero<=u&&count(native)&&native<=n-u)
    assert.match(lamports,/^(0|[1-9][0-9]*)$/)
    assert.ok(native>0||lamports==='0')
    assert.match(units,/^(0|[1-9][0-9]*)$/)
    assert.ok(u>0||units==='0')
    byId.set(id,item)
  }
  const differences=[],nativeReview=[],days=new Map()
  for(const r of rows){
    const {transfer_rows:n=0,usdc_rows:u=0,usdc_units:units='0',self_rows:self=0,zero_rows:zero=0,
      native_rows:native=0,lamports='0'}=byId.get(r.signature)??{}
    if(!days.has(r.day))days.set(r.day,{day:r.day,transfer_rows:0,transfer_signatures:0,usdc_rows:0,native_rows:0,self_rows:0,zero_rows:0,multi_leg_signatures:0})
    const d=days.get(r.day)
    d.transfer_rows+=n
    d.transfer_signatures+=Number(n>0)
    d.usdc_rows+=u
    d.native_rows+=native
    d.self_rows+=self
    d.zero_rows+=zero
    d.multi_leg_signatures+=Number(n>1)
    // Account-creation deposits and fee refunds are not System transfer instructions.
    if(native!==r.systemTransfers||lamports!==r.transferLamports||n!==u+native){
      nativeReview.push({day:r.day,signature:r.signature,systemTransfers:r.systemTransfers,
        accountsCreated:r.accountsCreated,rpcLamports:r.transferLamports,nativeRows:native,lamports,otherRows:n-u-native})
    }
    if(u!==r.legs||units!==r.instructionMicroUSDC||self!==r.self||zero!==r.zero){
      differences.push({day:r.day,signature:r.signature,rpcLegs:r.legs,rpcUnits:r.instructionMicroUSDC,
        batch:r.batch,self:r.self,selfRows:self,zero:r.zero,zeroRows:zero,transferRows:n,usdcRows:u,usdcUnits:units})
    }
  }
  return {days:[...days.values()].sort((a,b)=>a.day.localeCompare(b.day)),differences,nativeReview}
}

export function verify(){
  const {rows,report}=replay(evidence())
  assert.deepEqual(report,JSON.parse(read('payai-solana-summary.json')))
  assert.ok(sql.toString().includes("tx_signer = '"+report.address+"'"))
  for(const name of ['x402Daily','x402DailyV3','x402Cumulative']){
    const registered=read('../../../scripts/dune/owned/generated/'+name+'.sql').toString()
    assert.ok(!registered.includes(report.address),'Update pending-address review after migration')
  }
  console.log('Verified PayAI Solana RPC records',report.total)
  return rows
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const rows=verify()
  if(process.argv[2]){
    const result=compare(JSON.parse(readFileSync(process.argv[2])),rows)
    console.log(JSON.stringify(result,null,2))
    if(result.differences.length||result.nativeReview.length)process.exitCode=1
  }
}
