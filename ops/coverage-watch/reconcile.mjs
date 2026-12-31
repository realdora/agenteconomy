// Offline shadow review only. No import from collection, no DB writes and no automatic enrollment.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {mainnet,legacy} from '../../scripts/dune/payai-coverage.mjs'
import {validCount,validDay} from '../../scripts/dune/x402-contract.mjs'
import {addDays} from '../../scripts/coverage/lib.mjs'
import {registries,classify} from './scope.mjs'

const read=file=>JSON.parse(readFileSync(file))
const dayOf=time=>new Date(time*1000).toISOString().slice(0,10)
const fields=['x402Daily','x402Cumulative','x402Chains']
const sum=(list,fn)=>list.reduce((s,x)=>s+fn(x),0)
const mint='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

export function comparePayai({mentions,rollup,lookup,from,through,cutoffs}){
  assert(validDay(from)&&validDay(through)&&through>=from&&fields.every(k=>validDay(cutoffs[k])))
  assert(rollup.state==='QUERY_STATE_COMPLETED'&&!rollup.is_partial&&!rollup.next_uri&&rollup.next_offset==null)
  const rows=rollup.result.rows
  assert.equal(rows.length,rollup.result.metadata.total_row_count)
  const remaining=new Map(),prices=[],daily=[]
  for(const entry of mentions){
    const {signature,confirmationStatus,err,slot,blockTime}=entry
    assert(/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(signature)&&!remaining.has(signature),'Duplicate or invalid signature')
    assert(confirmationStatus==='finalized'&&err===null&&validCount(slot)&&validCount(blockTime))
    remaining.set(signature,entry)
  }
  for(let day=from;day<=through;day=addDays(day,1)){
    function summary(payer){
      const matches=rows.filter(r=>r.day===day&&r.tx_signer===payer)
      assert.equal(matches.length,1,'Missing or duplicate day/payer')
      const row=matches[0]
      assert([row.legs,row.signatures,row.eligible].every(validCount)&&row.legs>=row.signatures&&row.signatures>=row.eligible)
      assert(row.bad_keys===0&&row.unknown_legs===0)
      return row
    }
    const now=summary(mainnet),old=summary(legacy)
    let eligible=0,micro=0,zero=0,self=0
    // Current evidence pack includes one transfer per new-address signature.
    // Stop if the shape changes. Multi-leg legacy signatures use the distinct-tx summary.
    assert.equal(now.signatures,now.legs)
    for(const entry of now.audit_details.split(',')){
      const [sig,slot,amount,count,...extra]=entry.split(':')
      const hit=remaining.get(sig)
      assert(hit&&hit.slot===Number(slot)&&dayOf(hit.blockTime)===day,'Signature, slot or day mismatch')
      remaining.delete(sig)
      assert(validCount(Number(amount))&&/^\d+$/.test(amount))
      if(count==='1'&&Number(amount)>0&&!extra.length){
        eligible++
        micro+=Number(amount)
        prices.push(Number(amount))
      }else{
        assert(count==='0'&&amount==='0'&&extra.length===10&&extra[0]==='1'&&
          extra.every((s,i)=>i===6||i===7||s==='0'||i===0)&&
          ['0,1','1,0'].includes(extra.slice(6,8).join(',')),'Ambiguous transfer')
        zero+=Number(extra[6])
        self+=Number(extra[7])
      }
    }
    assert.deepEqual([eligible,zero,self,micro,eligible+zero+self],
      [now.eligible,now.zero_legs,now.self_legs,Number(now.micro_usdc),now.signatures])
    const combined=old.eligible+eligible
    const changes=Object.fromEntries(fields.map(k=>[k,{
      frozen:day<=cutoffs[k],delta:combined-(k==='x402Daily'?old.legs:old.signatures)
    }]))
    daily.push({day,eligible,zero,self,mentionOnly:0,micro,combined,changes})
  }
  assert.equal(rows.length,2*daily.length)
  for(const [sig,entry] of remaining){
    const tx=lookup(sig),keys=tx.transaction.message.accountKeys
    assert(tx.transaction.signatures[0]===sig&&tx.slot===entry.slot&&tx.meta.err===null&&tx.blockTime===entry.blockTime)
    assert(keys[0].signer&&keys[0].pubkey!==mainnet&&keys.some(k=>k.pubkey===mainnet&&!k.signer))
    const row=daily.find(d=>d.day===dayOf(entry.blockTime))
    assert(row,'Unexpected RPC day')
    row.mentionOnly++
  }
  prices.sort((a,b)=>a-b)
  const low=prices.filter(n=>n<=10000)
  const totals=Object.fromEntries(['eligible','zero','self','mentionOnly','micro','combined'].map(k=>[k,sum(daily,d=>d[k])]))
  assert(validCount(totals.micro))
  assert.equal(mentions.length,totals.eligible+totals.zero+totals.self+totals.mentionOnly)
  const deltas=Object.fromEntries(fields.map(k=>[k,{
    frozen:sum(daily,r=>r.changes[k].frozen?r.changes[k].delta:0),
    unfrozen:sum(daily,r=>r.changes[k].frozen?0:r.changes[k].delta)
  }]))
  return {daily,totals,deltas,atMostOneCent:{count:low.length,micro:sum(low,n=>n)}}
}

export function evidenceReview(matrix,sol,base,daily,tables){
  const review=(project,chain,role)=>{
    const entries=matrix.rows.filter(r=>r.observed&&r.project===project&&r.chain===chain&&r.role===role)
    assert.equal(entries.length,1,'Declaration changed for '+project)
    const claim=entries[0]
    return {address:claim.address,membership:classify(claim,tables)}
  }
  const payai=review('payai','solana','feePayer')
  assert(payai.address===mainnet&&fields.every(k=>payai.membership[k].status==='unlisted'&&
    tables[k].rows.some(r=>r.address===legacy&&r.chain==='solana'&&r.project.toLowerCase()==='payai')))
  const open=review('openfacilitator','solana','feePayer')
  assert.deepEqual(fields.map(k=>open.membership[k].status),['listed','unlisted','unlisted'])
  const ids=new Set(),byDay=new Map()
  for(const tx of sol){
    const key=tx.transaction.message.accountKeys[0],id=tx.transaction.signatures[0]
    assert(key.pubkey===open.address&&key.signer&&tx.meta.err===null&&id&&!ids.has(id))
    ids.add(id)
    const instructions=[...tx.transaction.message.instructions,...tx.meta.innerInstructions.flatMap(r=>r.instructions)]
    const legs=instructions.filter(i=>i.programId==='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'&&
      i.parsed?.type==='transferChecked'&&i.parsed.info.mint===mint)
    assert.equal(legs.length,1)
    const {source,destination,tokenAmount}=legs[0].parsed.info
    assert(source&&destination&&source!==destination&&tokenAmount.decimals===6&&/^[1-9]\d*$/.test(tokenAmount.amount)&&validCount(+tokenAmount.amount))
    const day=dayOf(tx.blockTime)
    const item=byDay.get(day)??{day,signatures:0,micro:0,frozen:day<=tables.x402Daily.frozenThrough}
    item.signatures++
    item.micro+=Number(tokenAmount.amount)
    byDay.set(day,item)
  }
  for(const item of byDay.values()){
    const matches=daily.filter(r=>r.period.slice(0,10)===item.day&&r.project==='OpenFacilitator')
    assert(matches.length===1&&matches[0].added_txs===item.signatures,'Recheck daily totals before attribution')
    item.dailyAddedRows=matches[0].added_txs
  }
  assert(byDay.size>0)
  const fluxa=review('fluxa','base','signer')
  assert(fields.every(k=>fluxa.membership[k].status==='attribution-review'&&
    fluxa.membership[k].matches.some(label=>label.toLowerCase()==='xecho/base')))
  const receipts=Object.values(base.receipts)
  assert(receipts.length&&new Set(receipts.map(r=>r.hash)).size===receipts.length&&
    receipts.every(r=>r.from===fluxa.address&&r.success===1&&/^0x[0-9a-f]{64}$/.test(r.hash)))
  return {openFacilitator:[...byDay.values()].sort((a,b)=>a.day.localeCompare(b.day)),
    fluxa:{alreadyListedAs:'xEcho/base',successful:receipts.length,additional:0,ownerConfirmed:false}}
}

if(import.meta.main){
  const [claims,mentions,paid,observations,archive,day]=process.argv.slice(2)
  assert(validDay(day))
  const tables=registries()
  const capture=read(join(archive,'production/days',day+'.json'))
  const reference=capture.files.find(f=>f.file==='dune/x402Daily/result.json')
  assert(capture.complete&&capture.date===day&&/^[a-f0-9]{64}$/.test(reference.sha256))
  const raw=readFileSync(join(archive,'production/objects',reference.sha256+'.blob'))
  assert.equal(createHash('sha256').update(raw).digest('hex'),reference.sha256)
  const additional=evidenceReview(read(claims),[0,1].map(n=>read(join(observations,'openfacilitator-tx'+n+'.json'))),
    read(join(observations,'base-fluxa-trace.json')),JSON.parse(raw).result.rows,tables)
  const payai=comparePayai({mentions:read(mentions),rollup:read(join(paid,'signatures-results.json')),
    lookup:id=>read(join(paid,'rpc',id+'.json')),from:addDays(day,-7),through:addDays(day,-1),
    cutoffs:Object.fromEntries(fields.map(k=>[k,tables[k].frozenThrough]))})
  console.log(JSON.stringify({payai,...additional},null,2))
}
