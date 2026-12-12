import {test} from 'node:test'
import assert from 'node:assert/strict'
import {baseFlows} from './base-flows.mjs'
const addr=n=>'0x'+String(n).padStart(40,'0')
const token='0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'
const leg=(i,src,dst,units='1000')=>({index:i,src:addr(src),dst:addr(dst),token,units})
const tx={sender:addr(5),hash:'0x'+'1'.repeat(64),blockHash:'0x'+'2'.repeat(64),success:true}
const a=leg(1,1,2),b=leg(2,2,3)
const run=(...logs)=>baseFlows({chainId:8453,transactions:[{...tx,logs}]})[0]
test('keeps gross, source and terminal units distinct and exact',()=>{
  const r=run(a,b)
  assert.deepEqual([r.kind,r.gross,r.source,r.terminal],['equal-route','2000','1000','1000'])
  assert.equal(run(a,{...b,units:'999'}).kind,'unequal-route')
  assert.equal(run({...a,units:'9007199254740993'}).gross,'9007199254740993')
})
test('cycles, unrelated legs, splits and mixed tokens cannot become single transfers',()=>{
  for(const other of [leg(2,2,1),leg(2,3,4),leg(2,1,3)]){
    assert.equal(run(a,other).source,null)
  }
  assert.equal(run(a,b,leg(3,3,4)).kind,'unresolved')
  assert.equal(run(a,{...b,token:addr(4)}).kind,'mixed-assets')
  assert.equal(run(leg(1,0,2)).kind,'mint-or-burn')
  assert.equal(run(leg(1,2,2)).kind,'self-or-zero')
  assert.equal(run({...a,units:'0'}).kind,'self-or-zero')
})
test('rejects duplicate or malformed evidence',()=>{
  for(const logs of [[a,a],[b,a],[{...a,units:'-1'}],[{...a,units:1}]])assert.throws(()=>run(...logs))
  const t={...tx,logs:[a]}
  assert.throws(()=>baseFlows({chainId:8453,transactions:[t,t]}))
  assert.throws(()=>baseFlows({chainId:1,transactions:[t]}))
})
test('archived Base transfers reconcile by transaction, sender, block and log',async()=>{
  const {example}=await import('../../ops/audit/verification-20261212/flows.mjs')
  assert.equal(example.activity-example.transfers,2)
  assert.equal(example.mixed.source,null)
})
