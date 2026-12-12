// Offline reconciliation only. No RPC, Dune submissions or publication.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const load=file=>JSON.parse(readFileSync(new URL(file,import.meta.url)))
const {addresses,rows}=load('dailycheck.json')
const prior=load('receipts.json')
const sol=load('openfac.json')
const start=1796428800, end=1797033600, day=86400
const usdc='0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'
const iso=t=>new Date(t*1000).toISOString().slice(0,10)
const seen=new Set()
function unique(id){assert(!seen.has(id));seen.add(id)}
function supported(project,addr){
  assert(prior.support.some(s=>s.project===project&&s.matched.some(([a])=>a===addr)))
}
assert(sol.oldest<start && sol.returned===1000)
assert.equal(sol.transactions.length,2)
for(const t of sol.transactions){
  unique(t.signature)
  supported('openfacilitator',t.payer)
  assert(prior.solana.some(x=>x.address===t.payer&&x.sig===t.signature&&x.blockTime===t.time))
  assert(t.time>=start&&t.time<end)
  assert.equal(t.logs.length,1)
  const [l]=t.logs
  assert.equal(l.type,'transferChecked')
  assert.equal(l.info.mint,'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')
  assert.equal(l.info.tokenAmount.decimals,6)
}
const sum=(items,f)=>items.reduce((n,x)=>n+f(x),0)
const weekly=[]
for(const [project,index,full] of [['DayDreams',1,true],['PayAI',7,false]]){
  const wallet=load(project+'.json')
  assert.equal(wallet.sender,addresses[index])
  supported(project.toLowerCase(),wallet.sender)
  for(const t of wallet.transactions){
    unique(t.hash)
    assert.match(t.hash,/^0x[a-f0-9]{64}$/)
    assert(t.time>=start&&t.time<end&&typeof t.success==='boolean')
    assert(t.logs.every(l=>Number.isSafeInteger(l.units)&&l.units>=0))
    if(!t.success)assert.equal(t.logs.length,0)
  }
  for(const e of prior.base.filter(x=>x.address===wallet.sender)){
    assert(wallet.transactions.some(t=>t.hash===e.hash&&t.block===e.block&&t.success))
  }
  for(let i=0;i<7;i++){
    const date=iso(start+i*day)
    const lo=rows[i].nonces[index],hi=rows[i+1].nonces[index]
    const tx=wallet.transactions.filter(t=>iso(t.time)===date).sort((a,b)=>a.nonce-b.nonce)
    assert(tx.every(t=>t.block>rows[i].blocks[0][0]&&t.block<=rows[i+1].blocks[0][0]))
    assert.equal(tx.at(0).nonce,lo)
    assert.equal(tx.at(-1).nonce,hi-1)
    assert(tx.every((t,k)=>Number.isSafeInteger(t.nonce)&&(!k||t.nonce>tx[k-1].nonce)))
    if(full)assert.equal(tx.length,hi-lo)
    const legs=t=>t.logs.filter(l=>l.token===usdc)
    const moved=tx.filter(t=>t.success&&legs(t).length===1).map(t=>legs(t)[0]).filter(l=>
      l.units>0 && l.src!==l.dst && ![l.src,l.dst].includes('0x'+'0'.repeat(40)))
    weekly.push({date,project,scope:full?'full':'edge blocks',nonceDelta:hi-lo,
      checked:tx.length,success:tx.filter(t=>t.success).length,
      usdcTx:tx.filter(t=>legs(t).length).length,multi:tx.filter(t=>legs(t).length>1).length,
      singlePositive:moved.length,positiveUnits:sum(moved,l=>l.units),microUSDC:sum(tx,t=>sum(legs(t),l=>l.units))})
  }
}
for(const t of sol.transactions)weekly.push({date:iso(t.time),project:'OpenFacilitator',scope:'finalized',checked:1,success:1,usdcTx:1,multi:0,microUSDC:Number(t.logs[0].info.tokenAmount.amount)})
console.table(weekly)
{
  const raw=process.argv[2]?JSON.parse(readFileSync(process.argv[2])):load('diagnostic.json')
  const data=Array.isArray(raw)?raw:raw.result.rows
  const keys=new Set()
  for(const r of data){
    const date=String(r.day).slice(0,10)
    assert(weekly.some(w=>w.date===date&&w.project===r.project),'Unexpected project or date')
    assert.equal(r.already_in_cumulative,r.project==='PayAI')
    const key=JSON.stringify([date,r.project,r.method])
    assert(!keys.has(key),'Repeated method group')
    keys.add(key)
    for(const n of [r.daily_units,r.transfer_txs,r.multi_usdc_txs,...(r.project==='OpenFacilitator'?[]:[r.failed_evm])])
      assert(Number.isSafeInteger(n)&&n>=0)
    assert(r.multi_usdc_txs<=r.transfer_txs)
  }
  for(const w of weekly){
    const group=data.filter(r=>r.project===w.project&&String(r.day).slice(0,10)===w.date)
    const ok=sum(group,r=>r.daily_units)
    assert(group.length>0,'Missing day '+w.date)
    if(w.nonceDelta)assert.equal(ok+sum(group,r=>r.failed_evm),w.nonceDelta,w.date)
    if(w.nonceDelta){
      for(const r of group){
        assert(Number.isSafeInteger(r.single_positive_usdc_txs)&&r.single_positive_usdc_txs>=0&&r.single_positive_usdc_txs<=r.daily_units)
        assert(/^\d+$/.test(String(r.single_positive_micro_usdc)))
      }
      const positive=sum(group,r=>r.single_positive_usdc_txs)
      const units=group.reduce((n,r)=>n+BigInt(r.single_positive_micro_usdc),0n)
      if(w.scope==='full'){
        assert.equal(positive,w.singlePositive)
        assert.equal(units,BigInt(w.positiveUnits))
      }else assert(positive>=w.singlePositive && units>=BigInt(w.positiveUnits))
    }
    if(w.scope!=='edge blocks'){
      assert.equal(ok,w.success)
      assert.equal(sum(group,r=>r.multi_usdc_txs),w.multi)
      assert(sum(group,r=>r.transfer_txs)>=w.usdcTx)
    }else assert(ok>=w.success && ok<=w.nonceDelta-w.checked+w.success)
  }
  console.log('Count checks passed. Gross USD and attribution still require separate review.')
}
const deploy=load('deploy.json')
const dd=load('DayDreams.json').transactions
assert.equal(deploy.code,'0x7f'+'ff'.repeat(31)+'e03601600081602082378035828234f58015156039578182fd5b8082525050506014600cf3')
assert(dd.some(t=>t.hash===deploy.hash&&t.to===deploy.to&&t.success&&!t.logs.length))
assert.equal(deploy.value,'0x0')
const payments=load('PayAI.json').transactions
assert.equal(payments.length,14)
const calls=load('calls.json')
for(const tx of payments){
  const decoded=calls.find(x=>x.hash===tx.hash)
  assert.equal(decoded.calls.length,1)
  const [c]=decoded.calls
  assert.equal(c.fn,'0xcf092995')
  assert.equal(c.to,usdc)
  assert.deepEqual(tx.logs,[{token:usdc,src:c.src,dst:c.dst,units:c.units}])
}
const direct=weekly.filter(r=>r.project==='DayDreams')
assert.equal(sum(direct,r=>r.checked),69)
assert.equal(sum(direct,r=>r.success),69)
assert.equal(sum(direct,r=>r.singlePositive),67)
assert.equal(sum(direct,r=>r.positiveUnits),65371005)
assert.equal(sum(weekly.filter(r=>r.project==='PayAI'),r=>r.positiveUnits),9164000)
assert.equal(sum(weekly.filter(r=>r.project==='OpenFacilitator'),r=>r.microUSDC),22000)
