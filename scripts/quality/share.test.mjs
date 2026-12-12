import test from 'node:test'
import assert from 'node:assert/strict'
import {displayShare,tokenShare} from '../dune/x402-contract.mjs'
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
