import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dailyMembership} from '../dune/owned/registry-lib.mjs'
import {quest} from '../dune/owned/questflow.mjs'
import {legacy} from '../dune/payai-coverage.mjs'
import {brave,payTo,price,baseUSDC,polygonUSDC,echo,uniqueSigners,currentSql,reviewSql,preview} from '../dune/owned/evm-review.mjs'
import {replay} from './evm-replay.mjs'

const before=currentSql()
const from='2026-12-26'
const next=reviewSql(before,from)
const members=dailyMembership(next.x402Daily)
const qBase=members.filter(r=>r.project==='Questflow'&&r.chain==='base').map(r=>r.address)
const polygon={sender:quest,chain:'polygon'}
const polymer='0x66c40946b0dffd04be467e18309857307ecd37cb'
const zero='0x'+'0'.repeat(40)
const leg={standard:'erc20',asset:baseUSDC,from:'payer',to:payTo,raw:price,usd:0.005}
const qLeg={...leg,asset:polygonUSDC,to:'merchant',usd:0.2}
const row=(hash,opts={},legs=[leg])=>({hash,time:from+' 00:00:00',chain:'base',sender:brave,...opts,legs})
const sum=(rows,key)=>rows.reduce((n,r)=>n+r[key],0)
const counts=r=>[sum(r.x402Daily,'txs'),sum(r.x402Cumulative,'total_txn'),
  sum(r.x402Chains,'total_txn'),r.x402TokenSplit[0].total_txs]
const checkLegacy=rows=>{
  const copy=replay(next,rows)
  copy.x402Daily=copy.x402Daily.map(r=>({...r,daily_version:'2026-12-13-daily-v3.1-celo'}))
  assert.deepEqual(copy,replay(before,rows))
}

test('no frozen membership, SQL hashes or previously counted windows are modified',()=>{
  assert.equal(qBase.length,10)
  assert.equal(members.filter(r=>r.address===brave&&r.added&&r.chain==='base').length,1)
  assert.equal(members.filter(r=>r.address===quest&&r.chain==='polygon').length,1)
  assert.ok(!next.x402Daily.includes('polgyon'))
  assert.deepEqual(currentSql(),before)
  assert.throws(()=>reviewSql(next,from),/pinned/)
  for(const name in before) assert.throws(()=>reviewSql({...before,[name]:before[name]+' '},from),/pinned/)
  const time='2026-12-25 23:59:59'
  checkLegacy([row('a',{time}),row('b',{time,...polygon},[{...qLeg,standard:'native'}]),
    row('c',{sender:qBase[0],time},[{...leg,raw:0}]),row('d',{sender:echo,time})])
})

test('Brave needs the observed Base price, contract, signer and merchant in the same event',()=>{
  const rejected=[{raw:0},{raw:price+1},{asset:polygonUSDC},{standard:'native'},{to:'other'},{index:null},
    {from:zero},{from:null},{from:brave},{from:payTo},{raw:null}]
  const rows=rejected.map((r,i)=>row('bad'+i,{},[{...leg,...r}]))
  rows.push(row('wrongNetwork',{chain:'polygon'}),row('failed',{success:0}),row('noEvent',{},[]),
    row('held',{sender:polymer}),row('split',{},[{...leg,to:'other'},{...leg,raw:1}]))
  assert.deepEqual(counts(replay(next,rows)),[0,0,0,0])
  const r=replay(next,[...rows,row('ok',{},[leg,{...leg,asset:null,standard:'native',usd:900}])])
  assert.deepEqual(counts(r),[1,1,1,1])
  assert.equal(r.x402Daily[0].project,'Brave')
  assert.equal(r.x402Daily[0].added_txs,1)
  assert.equal(r.x402Cumulative[0].facilitator,'Brave')
  assert.equal(r.x402Cumulative[0].total_vol,0.005)
  assert.deepEqual(r.x402TokenSplit[0],{usdc_vol:0.005,total_vol:0.005,usdc_txs:1,total_txs:1})
})

test('Questflow funding, self, burn, unrelated chain and other ineligible legs are not payments',()=>{
  const rows=qBase.map((to,i)=>row('gas'+i,polygon,[{...qLeg,standard:'native',asset:null,to,raw:1e15,index:null}]))
  for(const [i,bad] of [{to:'payer'},{to:zero},{from:zero},{raw:0},{raw:null},{asset:baseUSDC},
    {index:null},{from:qBase[0]},{to:qBase[9]},{to:quest},{to:null},{from:null}].entries())
    rows.push(row('bad'+i,polygon,[{...qLeg,...bad}]))
  rows.push(row('cross',{sender:quest}),row('other',{sender:qBase[1],chain:'polygon'},[qLeg]),
    row('baseInternal',{sender:qBase[0]},[{...leg,to:qBase[1]}]),
    row('baseNoEvent',{sender:qBase[0]},[]),row('noEvent',polygon,[]))
  assert.deepEqual(counts(replay(next,rows)),[0,0,0,0])
})

test('Questflow includes valid activity once on each chain, summing only eligible priced legs',()=>{
  const r=replay(next,[row('pay',polygon,[qLeg,{...qLeg,usd:0.3},{...qLeg,to:quest,usd:99}]),
    row('pay',{sender:qBase[0]},[{...leg,to:'store',usd:null}])])
  assert.deepEqual(counts(r),[2,2,2,1])
  assert.equal(r.x402Daily[0].project,'Questflow')
  assert.equal(r.x402Daily[0].added_txs,1)
  assert.equal(r.x402Cumulative[0].facilitator,'Questflow')
  assert.equal(r.x402Cumulative[0].total_vol,0.5)
  assert.equal(r.x402TokenSplit[0].usdc_vol,null)
  assert.deepEqual(r.x402Chains.map(r=>r.blockchain).sort(),['base','polygon'])
})

test('the same xEcho and FluxA signer cannot multiply counts or USD in any query',()=>{
  const x={project:'xEcho',chain:'base',address:echo}
  const f={...x,project:'FluxA',address:echo.toUpperCase()}
  assert.deepEqual(uniqueSigners([f,x]),[x])
  assert.equal(uniqueSigners([x,{...f,chain:'polygon'}]).length,2)
  assert.throws(()=>uniqueSigners([x,{...x,project:'other'}]),/attribution/)
  assert.throws(()=>uniqueSigners([{...x,address:brave},{...f,address:brave}]),/Duplicate/)
  const mutated={}
  for(const [name,sql] of Object.entries(next)) {
    const marker=name==='x402Daily'?`(${echo}, 'xEcho','base'),`:`('xecho', ${echo}, 'base'),`
    mutated[name]=sql.replaceAll(marker,marker+'\n    '+marker.replace(/xecho/i,'FluxA'))
    assert.notEqual(mutated[name],sql)
  }
  const rows=[row('one',{sender:echo}),row('two',{sender:echo},[{...leg,raw:1000,usd:0.001}])]
  const r=replay(mutated,rows)
  assert.deepEqual(r,replay(next,rows))
  assert.deepEqual(counts(r),[2,2,2,2])
  assert.equal(r.x402Daily[0].project,'xEcho')
  assert.equal(r.x402Cumulative[0].total_vol,0.006)
  assert.equal(r.x402TokenSplit[0].total_vol,0.006)
})

test('keep pre-existing Solana semantics, unrelated EVM rows and incomplete UTC-day exclusion',()=>{
  checkLegacy([row('sol',{chain:'solana',sender:legacy},[leg,leg]),
    row('old',{sender:members.find(r=>r.project==='Coinbase'&&r.chain==='base').address})])
  const r=replay(next,[row('today',{time:'2027-01-01 01:00:00'})])
  assert.deepEqual(counts(r),[0,1,0,1])
  assert.throws(()=>replay(next,[row('dup'),row('dup')]),/Repeated/)
})

test('staging requires a future, unpublished UTC day, exact source IDs and all four hashes',()=>{
  const read=f=>JSON.parse(readFileSync(new URL(f,import.meta.url),'utf8'))
  const data=read('../../public/data.json'),base=read('../dune/baselines.json')
  const today='2027-01-01'
  const stage=(day,source=data)=>preview(day,source,base,today)
  const {review}=stage('2099-01-01')
  assert.equal(review.active,false)
  assert.equal(Object.keys(review.queries).length,4)
  for(const day of ['2099-02-29',today,'2026-12-30','2026-01-01',null]) assert.throws(()=>stage(day))
  const changed=structuredClone(data)
  changed.meta.queries.x402Daily.queryId++
  assert.throws(()=>stage('2099-01-01',changed),/Unexpected published query/)
})
