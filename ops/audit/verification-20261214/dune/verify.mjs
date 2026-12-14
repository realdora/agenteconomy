// Frozen 2026-12-14 investigation. Offline only. Never fetch, repair or publish.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {compare} from '../../verification-20261212/payai-solana-check.mjs'
import {evidence,replay} from '../../verification-20261212/payai-solana.mjs'

const read=f=>readFileSync(new URL(f,import.meta.url))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const sum=(rows,key)=>rows.reduce((n,r)=>n+r[key],0)
const unique=(rows,key)=>assert.equal(new Set(rows.map(key)).size,rows.length,'Duplicate key')
const payaiSQL='../../verification-20261212/payai-solana-review.sql'
const receipts=JSON.parse(read('receipts.json'))

export function checkReceipt(r,x){
  assert.equal(r.state,'QUERY_STATE_COMPLETED')
  assert.equal(x.state,r.state)
  assert.equal(x.execution_id,r.executionId)
  assert.equal(x.is_execution_finished,true)
  assert.ok(!x.error&&!x.is_partial&&!x.next_uri&&x.next_offset==null)
  // Results use microseconds, status also reports fractions of a microsecond.
  assert.equal(x.execution_started_at,r.startedAt.slice(0,26)+'Z')
  assert.equal(x.execution_ended_at,r.executedAt.slice(0,26)+'Z')
  const {metadata,rows}=x.result
  assert.ok(Array.isArray(rows)&&rows.length>0)
  for(const n of [r.rowCount,metadata.row_count,metadata.total_row_count])assert.equal(rows.length,n)
  return {...r,result:x.result}
}

export function archive(name){
  const r=receipts.runs[name]
  assert.equal(sha(read(name==='payai'?payaiSQL:name+'.sql')),r.sqlSHA256)
  const raw=gunzipSync(read(name+'.json.gz'))
  assert.equal(sha(raw),r.resultSHA256)
  return checkReceipt(r,JSON.parse(raw))
}

export function payai(run,raw){
  const rpc=evidence()
  const {rows,report}=replay(rpc)
  assert.deepEqual(report,JSON.parse(read('../../verification-20261212/payai-solana-summary.json')))
  assert.ok(read(payaiSQL).includes(report.address))
  const {differences,nativeReview,days}=compare(run,rows)
  const transfers=run.result.rows
  const byId=new Map(transfers.map(t=>[t.tx_id,t]))
  const tx=new Map(rpc.transactions.map(t=>[t.signature,t]))
  const unmatched=rows.filter(r=>!byId.has(r.signature))
  assert.equal(unmatched.length,11)
  assert.equal(unmatched.filter(r=>!r.legs&&!r.systemTransfers&&!r.accountsCreated).length,6)
  assert.equal(differences.length,5)
  assert.equal(nativeReview.length,6)
  const targets=[...differences,...nativeReview].map(d=>d.signature)
  assert.equal(raw.length,targets.length)
  assert.deepEqual(raw.map(t=>t.id).sort(),targets.sort())
  unique(raw,t=>t.id)
  for(const t of raw){
    const ref=tx.get(t.id)
    assert.equal(t.success,true)
    assert.equal(t.payer_match,true)
    assert.equal(t.block_slot,ref.slot)
    assert.equal(Date.parse(t.block_time.replace(' ','T').replace(' UTC','Z')),ref.time*1000)
    for(const [key,field] of [['pre_usdc','before'],['post_usdc','after']]){
      const balances=ref.balances.filter(b=>b[field]!=null).map(b=>b.i+'='+b[field])
      assert.deepEqual([...t[key]].sort(),balances.sort(),'USDC balance mismatch')
    }
  }
  for(const d of differences){
    assert.ok(!byId.has(d.signature))
    assert.deepEqual([d.day,d.rpcLegs,d.batch,d.self,d.zero,d.rpcUnits],['2026-12-05',2,2,0,0,'10000'])
    const gains=tx.get(d.signature).balances.map(b=>BigInt(b.after??0)-BigInt(b.before??0)).filter(n=>n>0n)
    assert.equal(gains.length,2)
    assert.equal(gains[0]+gains[1],BigInt(d.rpcUnits))
  }
  for(const d of nativeReview){
    const t=tx.get(d.signature)
    const ix=[...t.outer,...t.inner.flatMap(g=>g.items)]
    const funding=ix.filter(i=>i.type==='createAccount')
    assert.deepEqual(funding.map(i=>i.units),['1488440'])
    assert.deepEqual([d.day,d.systemTransfers,d.rpcLamports,d.nativeRows,d.otherRows],
      ['2026-12-05',1,'1950720',2,0])
    // replay() independently checks each source and destination against native balance changes.
    assert.equal(BigInt(d.lamports),BigInt(d.rpcLamports)+BigInt(funding[0].units))
  }
  const micros=transfers.reduce((n,t)=>n+BigInt(t.usdc_units),0n)
  assert.equal(BigInt(report.total.instructionMicroUSDC)-micros,50000n)
  assert.ok(transfers.every(t=>t.usdc_rows===1&&t.transfer_rows===1+t.native_rows&&t.zero_rows<=t.self_rows))
  const external=transfers.filter(t=>!t.self_rows)
  const externalMicros=external.reduce((n,t)=>n+BigInt(t.usdc_units),0n)
  assert.equal(BigInt(report.total.externalMicroUSDC)-externalMicros,50000n)
  return {signatures:transfers.length,transferRows:sum(days,'transfer_rows'),microUSDC:String(micros),
    external:external.length,externalMicroUSDC:String(externalMicros),missingBatches:differences.length,
    nativeReviewed:nativeReview.length,days}
}

export function registry(rows){
  const prev=JSON.parse(read('../erc-transitions.json'))
  const days=Object.keys(prev)
  unique(rows,r=>r.day+'/'+r.blockchain)
  assert.deepEqual([...new Set(rows.map(r=>r.day))].sort(),days)
  for(const r of rows){
    assert.equal(r.invalid_keys,0)
    assert.equal(r.distinct_events,r.observed_rows)
    assert.ok(r.distinct_txs>0&&r.distinct_txs<=r.observed_rows)
  }
  const recent=JSON.parse(execFileSync('git',['show','74679a1:public/coverage-extensions.json'],
    {cwd:new URL('.',import.meta.url),maxBuffer:16000000})).erc8004Sources.recentRows
  const daysChecked=days.map(day=>{
    const published=prev[day].registry.at(-1).count
    const sources=prev[day].sources.at(-1).count
    const group=rows.filter(r=>r.day===day)
    const events=sum(group,'observed_rows'),txs=sum(group,'distinct_txs')
    if(day>='2026-11-28'){
      const archive=recent.filter(r=>r.day===day)
      assert.equal(sum(archive,'registered'),sources)
      assert.equal(events,published)
      for(const chain of new Set([...archive.map(r=>r.chain),...group.map(r=>r.blockchain)])){
        const reported=sum(archive.filter(r=>r.chain===chain),'registered')
        const observed=sum(group.filter(r=>r.blockchain===chain),'observed_rows')
        assert.equal(observed-reported,chain==='elysium'?published-sources:0,day+' '+chain)
      }
    }else assert.equal(events,sources)
    return {day,published,sources,events,txs,atCutoff:sum(group,'before_freeze')}
  })
  assert.equal(sum(daysChecked,'events'),21387)
  assert.equal(daysChecked.find(d=>d.day==='2026-07-04').atCutoff,1225)
  return daysChecked
}

function coverage(rows,field){
  assert.deepEqual(rows.map(r=>r.day).sort(),['09','10','11','12','13'].map(d=>'2026-12-'+d))
  for(const r of rows){
    assert.ok(r[field]>0&&r.first_time.startsWith(r.day+' 00:00:')&&r.last_time.startsWith(r.day+' 23:59:'))
  }
}

export function evm(polygon,peers,ultra){
  coverage(polygon,'network_rows')
  for(const [i,r] of polygon.entries()){
    if(i)assert.equal(r.min_block,polygon[i-1].max_block+1)
    assert.deepEqual([r.quest_tx,r.sender_rows,r.successful_txs,r.failed_txs],[null,0,0,0])
  }
  for(const chain of ['ethereum','bnb','base','arbitrum']){
    coverage(peers.filter(r=>r.chain_name===chain&&r.label==='other senders'),'observations')
  }
  const hits=peers.filter(r=>r.label!=='other senders')
  assert.equal(peers.length,22)
  assert.deepEqual(hits.map(r=>[r.label,r.chain_name,r.day,r.observations,r.distinct_txs,r.successful_txs,r.failed_txs]),
    [['Ultravioleta','arbitrum','2026-12-13',3,3,3,0],['Ultravioleta','ethereum','2026-12-13',14,14,14,0]])
  assert.equal(ultra.length,sum(hits,'distinct_txs'))
  unique(ultra,t=>t.txid)
  for(const h of hits)assert.equal(ultra.filter(t=>t.blockchain===h.chain_name).length,h.distinct_txs)
  for(const t of ultra){
    assert.match(t.txid,/^[A-F0-9]{64}$/)
    assert.ok(t.block_time.startsWith('2026-12-13 '))
    assert.equal(t.token_standard,'erc20')
    assert.equal(t.recipient,t.token)
    assert.equal(t.selector,'CF092995')
    if(t.blockchain==='ethereum')assert.deepEqual([t.symbol,t.raw_units,t.amount_usd],['USDC','0',0])
    else assert.deepEqual([t.symbol,t.raw_units],['USD₮0','10000'])
  }
  assert.equal(sum(ultra,'amount_usd').toFixed(8),'0.02999384')
  return {polygonRows:sum(polygon,'network_rows'),questflow:sum(polygon,'sender_rows'),
    ultravioleta:ultra.length,zero:ultra.filter(r=>r.raw_units==='0').length,usd:sum(ultra,'amount_usd')}
}

export function verify(){
  const {usage,runs,window}=receipts
  const all=Object.values(runs)
  unique(all,r=>r.executionId)
  assert.equal(runs.evm.state,'QUERY_STATE_CANCELLED')
  let previous=Date.parse(window[0])
  for(const r of all){
    assert.match(r.executionId,/^[0-9A-HJKMNP-TV-Z]{26}$/)
    assert.ok(previous<=Date.parse(r.checkedAt)&&Date.parse(r.checkedAt)<=Date.parse(r.startedAt))
    assert.ok(Date.parse(r.startedAt)<=Date.parse(r.executedAt))
    previous=Date.parse(r.executedAt)
  }
  assert.ok(previous<=Date.parse(window[1]))
  const rows=name=>archive(name).result.rows
  return {credits:{usageDelta:+(usage[1]-usage[0]).toFixed(3),compute:+sum(all,'compute').toFixed(9)},
    payai:payai(archive('payai'),rows('batch')),registry:registry(rows('erc')),
    evm:evm(rows('polygon'),rows('peers'),rows('ultra'))}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const result=verify()
  console.table(result.registry)
  const {days,...solana}=result.payai
  console.table(days)
  console.log({solana,evm:result.evm,credits:result.credits})
}
