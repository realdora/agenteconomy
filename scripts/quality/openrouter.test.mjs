import test from 'node:test'
import assert from 'node:assert/strict'
import {rankings} from './openrouter.mjs'

const row=(model_permaslug,date='2026-12-01',total_tokens='1')=>({model_permaslug,date,total_tokens})
const top=Array.from({length:50},(_,i)=>row('model/'+i))
test('count variants separately, other once, allow short days without a tail',()=>{
  const data=[row('a:free','2026-12-02'),...top,row('other'),row('a','2026-12-02')]
  assert.deepEqual(rankings({data}),{days:[{date:'2026-12-01',tokens:51},{date:'2026-12-02',tokens:2}],
    totalTokens:53,tailMissing:['2026-12-02']})
  assert.equal(rankings({rows:top}).totalTokens,50)
})
test('reject duplicate names or tails, impossible rankings and incomplete dates',()=>{
  for(const data of [[...top,top[0]],[...top,row('other'),row('other')],[...top,row('51')],
    [top[0],row('other')],[row('other')],[row('a','2026-02-29')],[top[0],row('a','2026-12-03')],
    [row('')],[row('a',undefined,'1.1')],[row('a',undefined,Number.MAX_SAFE_INTEGER),row('b','2026-12-02')]])
    assert.throws(()=>rankings({data}),/OpenRouter/)
})

test('UTC midnight and day strings use the same grouping key',()=>{
  const iso=row('a','2026-12-01T00:00:00.000Z')
  assert.equal(rankings({data:[iso]}).days[0].date,'2026-12-01')
  assert.throws(()=>rankings({data:[iso,row('a')]}),/Duplicate/)
})
