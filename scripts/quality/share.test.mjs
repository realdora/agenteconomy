import test from 'node:test'
import assert from 'node:assert/strict'
import {checkedTokenSplit,displayShare,displayTokenShare,tokenShare} from '../dune/x402-contract.mjs'
const row={usdc_vol:999999,total_vol:1000000,usdc_txs:9,total_txs:10}
test('rounded shares do not imply exclusivity or absence',()=>{
  assert.equal(tokenShare([row]).usdcSharePct,99.9999)
  assert.deepEqual([0,0.001,0.01,12.3456,99.99,99.9999,100,null].map(displayShare),
    ['0%','<0.01%','0.01%','12.35%','99.99%','>99.99%','100%','—'])
})
test('invalid aggregates fail instead of silently publishing a share',()=>{
  for(const bad of [{total_vol:0},{usdc_vol:null},{usdc_vol:'2abc'},{usdc_vol:1000001},{usdc_txs:11},{total_txs:10.1}])
    assert.throws(()=>tokenShare([{...row,...bad}]))
  assert.throws(()=>tokenShare([row,row]))
})

test('web mirror preserves split evidence and distinguishes rounded snapshots from exact ones',()=>{
  const legacy={asOf:'2026-12-12T12:54:24Z',windowDays:30,totalPayments:10,usdcSharePct:100}
  assert.equal(displayTokenShare(checkedTokenSplit(legacy)),'≈100%')
  const precise={...legacy,...tokenShare([row])}
  assert.deepEqual(checkedTokenSplit(precise),precise)
  assert.equal(displayTokenShare(checkedTokenSplit(precise)),'>99.99%')
  for(const usdcSharePct of [undefined,null,'',false,NaN,-1,101,'100'])
    assert.throws(()=>checkedTokenSplit({...legacy,usdcSharePct}))
  for(const patch of [{totalVol:undefined},{totalPayments:null},{usdcSharePct:100},{usdcTxs:11}])
    assert.throws(()=>checkedTokenSplit({...precise,...patch}))
  assert.throws(()=>checkedTokenSplit(undefined))
})
