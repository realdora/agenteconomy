// Base USDC only. Receipts measure token movement, not the purpose of a transfer.
import assert from 'node:assert/strict'
const usdc='0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'
const zero='0x'+'0'.repeat(40)
const address=a=>assert.match(a,/^0x[0-9a-f]{40}$/)
const hash=h=>assert.match(h,/^0x[0-9a-f]{64}$/)

export function baseFlows({chainId,transactions}){
  assert.equal(chainId,8453)
  const seen=new Set()
  return transactions.map(t=>{
    hash(t.hash)
    hash(t.blockHash)
    address(t.sender)
    assert.equal(typeof t.success,'boolean')
    assert(!seen.has(t.hash),'Duplicate transaction or conflicting receipt')
    seen.add(t.hash)
    let last=-1
    for(const l of t.logs){
      assert(Number.isSafeInteger(l.index)&&l.index>last,'Repeated or out-of-order log')
      last=l.index
      for(const a of [l.token,l.src,l.dst])address(a)
      assert.equal(typeof l.units,'string')
      assert.match(l.units,/^(0|[1-9][0-9]*)$/)
      assert(BigInt(l.units)<2n**256n)
    }
    const logs=t.logs.filter(l=>l.token===usdc)
    const gross=logs.reduce((n,l)=>n+BigInt(l.units),0n)
    const result=(kind,source=null,terminal=null)=>({
      hash:t.hash,kind,legs:logs.length,gross:String(gross),
      source:source?.units??null,terminal:terminal?.units??null
    })
    if(!t.success){
      assert(!t.logs.length,'Failed transaction with transfer logs')
      return result('failed')
    }
    if(!logs.length)return result('no-usdc')
    if(logs.some(l=>l.src===zero||l.dst===zero))return result('mint-or-burn')
    if(logs.some(l=>l.src===l.dst||l.units==='0'))return result('self-or-zero')
    if(logs.length!==t.logs.length)return result('mixed-assets')
    const [a,b]=logs
    if(logs.length===1)return result('single',a,a)
    if(logs.length!==2||a.dst!==b.src||a.src===b.dst)return result('unresolved')
    // Equal amounts show an observed path. A common intermediary alone cannot
    // prove that both legs belong to one purchase. Never infer a fee.
    return result(a.units===b.units?'equal-route':'unequal-route',a,b)
  })
}
