import test from 'node:test'
import assert from 'node:assert/strict'
import {registryHistory,requireReviewedHistory,checkRegistryFold} from '../dune/registry-history.mjs'
import {foldRegistryWindow} from '../dune/baseline-lib.mjs'

const [d1,d2,d3,d4]=[6,7,8,9].map(n=>'2026-04-0'+n)
const frozen={cutoff:d2,totalAgents:1,chains:[{name:'Base',agents:1}],daily:[{day:d1,agents:1}]}
const registry={asOf:d4+'T09:00:00Z',daily:[...frozen.daily,{day:d2,agents:5928},{day:d3,agents:0},{day:d4,agents:99}]}
const source={asOf:d4,daily:[{day:d1,total:1},{day:d2,total:5931},{day:d3,total:0},{day:d4,total:999}]}
const check=(r=registry,s=source)=>registryHistory(frozen,r,s)
test('ERC-8004 uses the common complete window and recognizes only recorded differences',()=>{
  const h=check()
  assert.equal(h.through,d3)
  assert.equal(h.comparedDays,3)
  assert.equal(h.matchedDays,2)
  assert.deepEqual(h.mismatches,[{day:d2,published:5928,sources:5931,reviewed:true}])
  requireReviewedHistory(h)
  const copy=structuredClone(source)
  copy.daily[1].total++
  assert.throws(()=>requireReviewedHistory(check(registry,copy)),/Unverified/)
  copy.daily[1].total=5928
  assert.deepEqual(check(registry,copy).mismatches,[])
  assert.equal(check(registry,{daily:source.daily.slice(0,2),asOf:d2}).comparedDays,2)
})
test('no silent zeros, duplicate days, revisions to frozen counts or observations past the declared date',()=>{
  for(const rows of [source.daily.filter(r=>r.day!==d3),source.daily.slice(1)]){
    const h=check(registry,{...source,daily:rows})
    assert.equal(h.missing.length,1)
    assert.throws(()=>requireReviewedHistory(h),/Unverified/)
  }
  assert.throws(()=>check(registry,{...source,daily:[source.daily[0],...source.daily]}),/duplicate/)
  assert.throws(()=>check({...registry,daily:[{day:d1,agents:2},...registry.daily.slice(1)]}),/conflicts/)
  assert.throws(()=>check(registry,{...source,asOf:d2}),/outside/)
  assert.throws(()=>requireReviewedHistory(check({...registry,daily:registry.daily.slice(0,2)})),/Unverified/)
})
test('only an exact verified increment can move a registry cutoff',()=>{
  const folded=foldRegistryWindow(frozen,[{blockchain:'base',block_date:d2,registered:5928}],d3)
  const ext={erc8004Sources:structuredClone(source),runs:{erc8004Sources:{ok:true,window:{end:d4}}}}
  assert.throws(()=>checkRegistryFold(frozen,folded,ext),/mismatch/)
  ext.erc8004Sources.daily[1].total=5928
  assert.throws(()=>checkRegistryFold(frozen,folded,ext),/chain-level/)
  ext.erc8004Sources.recentRows=[{day:d2,registered:5928,chain:'elysium'}]
  assert.throws(()=>checkRegistryFold(frozen,folded,ext),/breakdown/)
  ext.erc8004Sources.recentRows[0].chain='base'
  checkRegistryFold(frozen,folded,ext)
  assert.throws(()=>checkRegistryFold(frozen,{...folded,totalAgents:folded.totalAgents+1},ext),/total mismatch/)
  assert.throws(()=>checkRegistryFold(frozen,{...folded,daily:folded.daily.slice(1)},ext),/history/)
  ext.runs.erc8004Sources.ok=false
  assert.throws(()=>checkRegistryFold(frozen,folded,ext),/cover/)
})
