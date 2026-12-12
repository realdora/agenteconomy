// Fixed PayAI Solana cohort. Never submit SQL, fetch data or update a baseline here.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'

const read=f=>readFileSync(new URL(f,import.meta.url))
const {solana}=JSON.parse(read('registry-observations.json'))
const mint='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const token='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
const token2022='TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
const system='11111111111111111111111111111111'
const setup=new Set(['initializeImmutableOwner','initializeAccount3','getAccountDataSize'])
const day=t=>new Date(t*1000).toISOString().slice(0,10)
const sha=value=>createHash('sha256').update(value).digest('hex')
const amount=s=>{
  assert.match(s,/^(0|[1-9][0-9]*)$/)
  return BigInt(s)
}

// Filter finalized signature pages only after checking EVERY signature against the original page hashes.
// Each tuple contains signature, slot, blockTime and success flag. Neither memos nor wallet owner lists are needed.
export function windowRows(pages){
  assert.equal(pages.length,solana.pages.length)
  const seen=new Set(),rows=[]
  let last=Infinity
  pages.forEach((page,i)=>{
    const anchor=solana.pages[i]
    assert.equal(page.length,anchor.count)
    assert.equal(sha(page.map(r=>r[0]).join('\n')),anchor.sha256)
    assert.equal(page[0][2],anchor.start)
    assert.equal(page.at(-1)[2],anchor.end)
    for(const [signature,slot,time,ok] of page){
      assert.ok(!seen.has(signature)&&Number.isSafeInteger(time)&&Number.isSafeInteger(slot)&&slot<=last)
      seen.add(signature)
      last=slot
      if(time>=1796428800 && time<1797033600){
        assert.equal(ok,true)
        rows.push({signature,slot,time})
      }
    }
  })
  for(const d of solana.days){
    const hits=rows.filter(r=>day(r.time)===d.day)
    assert.equal(hits.length,d.ok)
    assert.deepEqual([hits[0],hits.at(-1)],solana.samples.filter(r=>r.day===d.day).map(({signature,slot,time})=>({signature,slot,time})))
  }
  return rows
}

// Build the compact audit record from getTransaction(jsonParsed, finalized, maxSupportedTransactionVersion=1).
// Preserve only the relevant instruction fields and local account indices. Re-check the amounts on replay.
export function project(tx){
  assert.equal(tx.meta.err,null)
  assert.ok(Array.isArray(tx.meta.innerInstructions))
  const {accountKeys:keys,instructions}=tx.transaction.message
  const idx=pk=>{
    const i=keys.findIndex(k=>k.pubkey===pk)
    assert.ok(i>=0)
    return i
  }
  const balances=new Map(),owners=new Map()
  for(const [field,items] of [['before',tx.meta.preTokenBalances],['after',tx.meta.postTokenBalances]]){
    for(const {accountIndex:i,mint:id,owner,uiTokenAmount:t} of items){
      assert.ok(keys[i])
      assert.ok(owner)
      if(!owners.has(owner))owners.set(owner,owners.size)
      const row=balances.get(i)??{i,mint:id,decimals:t.decimals,owner:owners.get(owner)}
      assert.equal(row.owner,owners.get(owner))
      assert.equal(row.mint,id)
      assert.equal(row.decimals,t.decimals)
      assert.ok(!(field in row))
      row[field]=t.amount
      balances.set(i,row)
    }
  }
  function parse(programId,parsed){
    const type=parsed?.type,info=parsed?.info
    if(programId===system){
      if(type==='transfer'||type==='createAccount'){
        assert.ok(Number.isSafeInteger(info.lamports)&&info.lamports>=0)
        return {programId,type,src:idx(info.source),dst:idx(type==='transfer'?info.destination:info.newAccount),
          units:String(info.lamports)}
      }
      assert.ok(['assign','allocate'].includes(type),'Review system instruction '+type)
      return {programId,type}
    }
    if(programId!==token && programId!==token2022)return {programId}
    assert.ok(type,'Unparsed SPL instruction')
    if(setup.has(type))return {programId,type}
    if(type==='batch'){
      assert.ok(info.instructions.length)
      return {programId,type,children:info.instructions.map(item=>parse(programId,item))}
    }
    if(type==='transferChecked'){
      return {programId,type,src:idx(info.source),dst:idx(info.destination),mint:info.mint,
        units:info.tokenAmount.amount,decimals:info.tokenAmount.decimals}
    }
    if(type==='closeAccount')return {programId,type,i:idx(info.account)}
    throw Error('Review SPL instruction '+type)
  }
  const instruction=i=>parse(i.programId,i.parsed)
  const inner=tx.meta.innerInstructions.map(({index,instructions})=>({index,items:instructions.map(instruction)}))
  const outer=instructions.map(instruction)
  const native=[]
  if([...outer,...inner.flatMap(g=>g.items)].some(ix=>ix.programId===system&&ix.units!==undefined)){
    tx.meta.preBalances.forEach((v,i)=>{
      const w=tx.meta.postBalances[i]
      if(v===w&&i!==0)return
      assert.ok([v,w,tx.meta.fee].every(Number.isSafeInteger))
      const delta=BigInt(w)-BigInt(v)+(i===0?BigInt(tx.meta.fee):0n)
      if(delta!==0n)native.push([i,String(delta)])
    })
  }
  return {signature:tx.transaction.signatures[0],slot:tx.slot,time:tx.blockTime,version:tx.version,
    payer:keys[0].pubkey,signer:keys[0].signer,target:idx(solana.address),targetSigner:keys[idx(solana.address)].signer,
    outer,inner,native,balances:[...balances.values()]}
}

export function inspect(row,expected){
  const {signature,slot,time,version,payer,signer,outer,inner,balances}=row
  assert.deepEqual({signature,slot,time},expected)
  assert.ok(Number.isInteger(row.target)&&row.target>=0)
  assert.equal(payer===solana.address,row.target===0)
  assert.equal(typeof row.targetSigner,'boolean')
  if(row.target===0)assert.equal(row.targetSigner,true)
  assert.equal(signer,true)
  assert.ok(['legacy',0,1].includes(version))
  const accounts=new Map(balances.map(b=>[b.i,b]))
  assert.equal(accounts.size,balances.length)
  const deltas=new Map(),closed=new Set(),legs=[]
  const change=(i,n)=>deltas.set(i,(deltas.get(i)??0n)+n)
  const nativeChanges=new Map(),funding=[]
  function visit(ix,nested,batch=false){
    const {programId,type,src,dst}=ix
    if(programId===system){
      if(type==='transfer'||type==='createAccount'){
        const units=amount(ix.units)
        nativeChanges.set(src,(nativeChanges.get(src)??0n)-units)
        nativeChanges.set(dst,(nativeChanges.get(dst)??0n)+units)
        funding.push(ix)
      }else assert.ok(['allocate','assign'].includes(type))
      return
    }
    if(programId!==token && programId!==token2022)return
    if(setup.has(type))return
    if(type==='batch'){
      assert.ok(ix.children.length)
      for(const sub of ix.children){
        assert.equal(sub.programId,programId)
        visit(sub,nested,true)
      }
      return
    }
    if(type==='closeAccount'){
      assert.ok(accounts.has(ix.i))
      closed.add(ix.i)
      return
    }
    assert.equal(type,'transferChecked')
    assert.equal(ix.mint,mint)
    assert.equal(ix.decimals,6)
    for(const i of [src,dst]){
      assert.equal(accounts.get(i)?.mint,ix.mint)
      assert.equal(accounts.get(i).decimals,ix.decimals)
    }
    const units=amount(ix.units)
    change(src,-units)
    change(dst,units)
    legs.push({nested,batch,units,self:src===dst,sameOwner:accounts.get(src).owner===accounts.get(dst).owner})
  }
  for(const ix of outer)visit(ix,false)
  const seen=new Set()
  for(const {index,items} of inner){
    assert.ok(outer[index]&&!seen.has(index))
    seen.add(index)
    for(const ix of items)visit(ix,true)
  }
  assert.deepEqual(new Map(row.native.map(([i,v])=>[i,BigInt(v)])),
    new Map([...nativeChanges].filter(([,n])=>n!==0n)),'Native balance mismatch for '+signature)
  const ownerChanges=new Map()
  for(const b of balances){
    assert.ok(Number.isInteger(b.owner))
    if(b.after===undefined)assert.ok(closed.has(b.i))
    const actual=amount(b.after??'0')-amount(b.before??'0')
    assert.equal(actual,deltas.get(b.i)??0n,'Token balance mismatch for '+signature)
    if(b.mint===mint)ownerChanges.set(b.owner,(ownerChanges.get(b.owner)??0n)+actual)
  }
  if(row.target!==0){
    // Wallet mentions, including unsolicited inbound transfers, are not fee-payer activity.
    const incoming=funding.filter(ix=>ix.dst===row.target&&ix.type==='transfer')
    return {signature,day:day(time),version,excluded:true,targetSigner:row.targetSigner,
      incomingLamports:incoming.reduce((n,ix)=>n+amount(ix.units),0n).toString()}
  }
  return {signature,day:day(time),version,
    systemTransfers:funding.filter(x=>x.type==='transfer').length,
    accountsCreated:funding.filter(x=>x.type==='createAccount').length,
    transferLamports:funding.filter(x=>x.type==='transfer').reduce((n,x)=>n+amount(x.units),0n).toString(),
    legs:legs.length,inner:legs.filter(l=>l.nested).length,
    batch:legs.filter(l=>l.batch).length,zero:legs.filter(l=>l.units===0n).length,
    self:legs.filter(l=>l.self).length,sameOwner:legs.filter(l=>l.sameOwner).length,
    positiveExternal:legs.filter(l=>!l.sameOwner&&l.units>0n).length,
    instructionMicroUSDC:legs.reduce((s,l)=>s+l.units,0n).toString(),
    externalMicroUSDC:legs.reduce((s,l)=>l.sameOwner?s:s+l.units,0n).toString(),
    creditedMicroUSDC:[...ownerChanges.values()].reduce((s,n)=>n>0n?s+n:s,0n).toString()}
}

export function summarize(scanned){
  const rows=scanned.filter(r=>!r.excluded)
  const sum=key=>rows.reduce((n,r)=>n+r[key],0)
  const units=key=>rows.reduce((n,r)=>n+amount(r[key]),0n).toString()
  return {indexed:scanned.length,excluded:scanned.length-rows.length,signatures:rows.length,noUSDC:rows.filter(r=>!r.legs).length,singleUSDC:rows.filter(r=>r.legs===1).length,
    multipleUSDC:rows.filter(r=>r.legs>1).length,transferSignatures:rows.filter(r=>r.legs>0).length,
    systemTransfers:sum('systemTransfers'),accountsCreated:sum('accountsCreated'),transferLamports:units('transferLamports'),
    transferInstructions:sum('legs'),inner:sum('inner'),batched:sum('batch'),zero:sum('zero'),
    self:sum('self'),sameOwner:sum('sameOwner'),positiveExternal:sum('positiveExternal'),
    externalSignatures:rows.filter(r=>r.positiveExternal>0).length,
    instructionMicroUSDC:units('instructionMicroUSDC'),externalMicroUSDC:units('externalMicroUSDC'),
    creditedMicroUSDC:units('creditedMicroUSDC')}
}

export function replay(data){
  const expected=windowRows(data.pages)
  assert.equal(data.transactions.length,expected.length)
  const scanned=data.transactions.map((r,i)=>inspect(r,expected[i]))
  const rows=scanned.filter(r=>!r.excluded)
  const excluded=scanned.filter(r=>r.excluded)
  const days=solana.days.map(d=>({day:d.day,...summarize(scanned.filter(r=>r.day===d.day))}))
  const total=summarize(scanned)
  assert.equal(total.noUSDC+total.singleUSDC+total.multipleUSDC,total.signatures)
  assert.ok(total.transferInstructions>=total.singleUSDC+2*total.multipleUSDC)
  return {rows,report:{address:solana.address,days,total,excluded}}
}

export function evidence(){
  const raw=read('payai-solana.json.gz')
  assert.equal(sha(raw),'302729b855509ce71f6cb128272386bf16bdc22ba01c43ec9d20d8b9741d0458')
  return JSON.parse(gunzipSync(raw))
}
