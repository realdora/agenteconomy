import test from 'node:test'
import assert from 'node:assert/strict'
import {blocksRegistryChange,registryHistory,requireReviewedHistory,checkRegistryFold,explainHistory} from '../dune/registry-history.mjs'
import {foldRegistryWindow,assertFoldCoverage} from '../dune/baseline-lib.mjs'
import {registryReview} from './registry-review.mjs'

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
  assert.deepEqual(explainHistory(h),{frozenRegistry:[{day:d2,shortfall:3}],sourceElysium:[],unresolved:[]})
  assert.deepEqual(explainHistory({missing:[{day:d1}],mismatches:[
    {day:'2026-11-28',published:1649,sources:1441},{day:d2,published:5928,sources:5932,reviewed:true}
  ]}),{frozenRegistry:[],sourceElysium:[{day:'2026-11-28',shortfall:208}],unresolved:[d2,d1]})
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

test('a late completion, missing timestamp or incomplete result cannot seal a UTC date',()=>{
  const cutoff='2026-07-05'
  const sample={execution_started_at:'2026-07-05T00:00:00Z',execution_ended_at:'2026-07-05T00:01:00Z',
    state:'QUERY_STATE_COMPLETED',result:{rows:[{registered:1}],metadata:{total_row_count:1}}}
  assert.doesNotThrow(()=>assertFoldCoverage(sample,cutoff,200))
  for (const patch of [
    {execution_started_at:'2026-07-04T07:52:43.20555Z'},
    {execution_started_at:'2026-07-05T00:10:00+01:00'},
    {execution_started_at:null},{is_partial:true},{error:{}},{_executionStatus:{is_partial:true}},{next_offset:0},{_executionStatus:{execution_started_at:'2026-07-04T10:00:00Z'}},{state:'QUERY_STATE_COMPLETED_PARTIAL'},{next_offset:1},
    {result:{rows:[{}],metadata:{total_row_count:2}}}
  ]) assert.throws(()=>assertFoldCoverage({...sample,...patch},cutoff,200))
  assert.throws(()=>assertFoldCoverage(sample,cutoff,1))
})

test('only disagreements in the two displayed weeks block the weekly change',()=>{
  const h={from:'2026-04-06',through:'2026-12-11',missing:[],mismatches:[{day:'2026-11-27'}]}
  assert.equal(blocksRegistryChange(h,h.through),false)
  h.mismatches[0].day='2026-11-28'
  assert.equal(blocksRegistryChange(h,h.through),true)
  h.mismatches=[]
  h.missing=[{day:h.through}]
  assert.equal(blocksRegistryChange(h,h.through),true)
  assert.equal(blocksRegistryChange(h,'2026-12-12'),true)
  assert.equal(registryHistory(frozen,registry,source,d3).through,d2)
})

test('the frozen March comparison adds only disclosure, and archived changes require review',()=>{
  // Freeze only the observed counts needed for the comparison. A future
  // reconciliation in public data must not rewrite this regression scenario.
  const opening=[
    1,null,null,6,13708,8118,1174,106,108,1547,3183,614,2477,639,13955,605,3329,400,
    548,765,3222,1740,5516,3883,310,381,621,8886,434,205,735,1962,1558,743,916,
    5458,5758,7734,6672,2903,2413,2601,2219,2357,2502,1669,2005,1990,1954,4186,
    3991,2407,2748,1783,1863,1755,1749,1402,3459,1604,1436,2487,3508,1078,1269,
    1096,1039,1021,938,613,739
  ]
  const mismatches=[['04-07',5928,5931],['05-05',303,1032],['07-04',1203,6582],['09-16',2983,3010]]
    .map(([date,published,sources])=>({day:'2026-'+date,published,sources,reviewed:true}))
  const history={from:d1,through:'2026-12-24',comparedDays:263,matchedDays:259,missing:[],mismatches}
  const daily=Array.from({length:opening.length+history.comparedDays},(_,i)=>{
    const day=new Date(Date.UTC(2026,0,25+i)).toISOString().slice(0,10)
    const total=i<opening.length?opening[i]:(mismatches.find(r=>r.day===day)?.sources??100)
    return {day,total}
  }).filter(r=>r.total!=null)
  const s={since:'2026-01-25',asOf:history.through,daily,reconcile:{history}}
  const input=structuredClone(s)
  const review=registryReview(s)
  assert.deepEqual(s,input)
  assert.equal(review.comparedDays,s.reconcile.history.comparedDays+69)
  assert.equal(review.extra,6148)
  assert.deepEqual(review.differences.map(r=>r.sources-r.published),[1,1,2,2,4,3,729,5379,27])
  for(const date of ['2026-03-12','2026-03-16','2026-07-04']){
    const bad=structuredClone(s)
    bad.daily.find(r=>r.day===date).total++
    assert.throws(()=>registryReview(bad))
  }
  const bad=structuredClone(s)
  bad.reconcile.history.mismatches[0].published++
  assert.throws(()=>registryReview(bad))
  const missing=structuredClone(s)
  missing.daily.shift()
  assert.throws(()=>registryReview(missing))
  const regression=structuredClone(s)
  regression.reconcile.history.mismatches.push({day:'2026-11-28',published:1649,sources:1441,reviewed:true})
  regression.reconcile.history.matchedDays--
  regression.daily.find(r=>r.day==='2026-11-28').total=1441
  assert.throws(()=>registryReview(regression))
})
