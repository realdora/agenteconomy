import test from 'node:test'
import assert from 'node:assert/strict'
import {normalize,registries,classify,parseRows} from './scope.mjs'
import {checkHistory,seed,matrix,advance,targets} from './history.mjs'
import {mainnet,legacy} from '../../scripts/dune/payai-coverage.mjs'
import {collect,report} from './run.mjs'
import {readFileSync} from 'node:fs'

const tables=registries(), initial=seed()
const baseline=JSON.parse(readFileSync(new URL('./2026-12-28.json',import.meta.url)))
const endpoint=targets.find(t=>t.project==='payai')
const tick=(override={},history=initial,day=29)=>{
  const endpoints=baseline.endpoints.map(r=>r.project==='payai'?{...r,...override}:r)
  return advance(history,{observed:'2026-12-'+day,endpoints})
}
const currentPayer=x=>x.history.find(r=>r.project==='payai'&&r.network==='solana'&&r.role==='feePayer'&&r.address===mainnet)
const base='0x'+'a'.repeat(40)

test('verified registries include extensions once and retain the chain typo for review',()=>{
  assert.deepEqual(Object.values(tables).map(t=>t.rows.length),[129,131,131])
  assert(tables.x402Daily.rows.some(r=>r.project==='Questflow'&&r.chain==='polgyon'))
  assert.throws(()=>parseRows('x402Daily','changed',tables.x402Daily.hash),/hash/)
})
test('PayAI addresses have different declared roles and pinned membership',()=>{
  assert.equal(currentPayer(initial).firstSeen,'2026-12-14')
  const rows=matrix(initial,tables).filter(r=>r.role==='feePayer'&&r.project==='payai')
  assert.equal(rows.filter(r=>r.network==='solana').length,1)
  assert(rows.some(r=>r.address===legacy&&r.scope==='test'))
  assert(Object.values(rows.find(r=>r.address===mainnet).membership).every(m=>m.status==='unlisted'))
  assert(Object.values(classify({project:'payai',...normalize('solana',legacy,'feePayer')},tables)).every(m=>m.status==='listed'))
})
test('identity normalizes EVM case, preserves Solana case and distinguishes test and unmapped',()=>{
  assert.equal(normalize('base',base.toUpperCase()).address,base)
  assert.equal(normalize('solana',mainnet).address,mainnet)
  assert.equal(normalize('solana','0'.repeat(40)),null)
  assert.equal(normalize('solana:*',mainnet).scope,'unspecified')
  assert.equal(normalize('eip155:*','nobody'),null)
  assert.equal(normalize('eip155:84532',base).scope,'test')
  assert.equal(normalize('eip155:123456789',base).scope,'unmapped')
})
test('Dexter source aliases never double the same claim, and duplicate legacy names are normalized',()=>{
  const rows=matrix(initial,tables)
  const dex=rows.filter(r=>r.project==='dexter'&&r.network==='solana'&&r.role==='feePayer')
  assert.equal(dex.length,1)
  assert.equal(dex[0].sources.length,2)
  assert.equal(rows.filter(r=>r.project==='polygon'&&r.observed&&r.membership.x402Daily.status==='listed').length,8)
})
test('distinguish same address under another project from broader EVM joins',()=>{
  const rows=matrix(initial,tables)
  const fluxa=rows.find(r=>r.project==='fluxa')
  assert.equal(fluxa.membership.x402Daily.status,'attribution-review')
  assert(fluxa.membership.x402Daily.matches.includes('xEcho/base'))
  const uv=rows.find(r=>r.project==='ultravioletadao'&&r.chain==='arbitrum')
  assert.equal(uv.membership.x402Daily.status,'chain-mismatch')
  assert.equal(uv.membership.x402Chains.status,'address-only-review')
})
test('outage, malformed rows and empty responses preserve prior evidence without removal',()=>{
  for(const sample of [{http:503},{http:308},{http:0},{signers:{},payers:[]},{signers:null},{payers:[['solana','xxx']]}]){
    const h=tick(sample)
    assert.equal(h.changes.length,0)
    assert.equal(currentPayer(h).state,'held')
    assert.equal(currentPayer(h).lastSeen,initial.observed)
    assert.equal(currentPayer(h).effectiveUntil,null)
    assert.equal(h.sources.find(s=>s.project==='payai').lastUsable>=initial.observed,true)
  }
})
test('a change is reported once, never implies an effective date, and can revert',()=>{
  assert.equal(tick().changes.length,0)
  const diff={payers:[['solana',legacy]]}
  const x=tick(diff)
  assert.deepEqual(x.changes.map(c=>c.change).sort(),['first-observed','missing-from-list'])
  assert.equal(currentPayer(x).effectiveUntil,null)
  assert.equal(x.history.find(r=>r.project==='payai'&&r.network==='solana-devnet'&&r.role==='feePayer').state,'held')
  const again=tick(diff,x,30)
  assert.equal(again.changes.length,0)
  const y=tick({},again,31)
  assert.equal(currentPayer(y).state,'seen')
  assert(y.changes.some(c=>c.change==='reappeared'&&c.address===mainnet))
  assert.equal(currentPayer(y).firstSeen,'2026-12-14')
})
test('partial EVM list cannot mark other claims removed',()=>{
  const h=tick({signers:{'eip155:*':['broken',base]}})
  assert.equal(h.changes.length,1)
  assert.equal(h.changes[0].change,'first-observed')
  assert.equal(h.sources.find(r=>r.project==='payai').status,'partial')
})
test('read-only report counts monitored endpoints once per URL',()=>{
  assert.equal(targets.length,35)
  const current=tick()
  const r=report(current,tables)
  assert.equal(Object.values(r.status).reduce((a,b)=>a+b),36)
  assert(r.candidates.every(x=>x.scope==='mainnet'))
  assert.throws(()=>advance(current,baseline),/history order/)
  assert.throws(()=>advance(null,{...baseline,endpoints:[]}),/Incomplete/)
})
test('only approved URLs can be fetched, and redirects, timeouts and non-JSON cannot erase history',async()=>{
  await assert.rejects(collect({...endpoint,url:'https://example.test/supported'}),/not allowed/)
  for(const [request,code] of [
    [()=>{throw Error('timeout')},0],
    [()=>new Response('no',{status:401}),401],
    [()=>new Response(null,{status:308}),308],
    [()=>new Response('blocked'),200],
    [()=>new Response('x'.repeat(2097153)),200],
    [()=>Response.json({kinds:[{}],signers:{}}),200]
  ]){
    const row=await collect(endpoint,request)
    assert.equal(row.http,code)
    assert.equal(row.signers,undefined)
    assert.equal(currentPayer(tick({...row,signers:undefined,payers:undefined})).state,'held')
  }
})
test('canonical RPC and legacy network names collapse to one fee payer',async()=>{
  const row=await collect(endpoint,(url,opt)=>{
    assert.equal(url,endpoint.url)
    assert.equal(opt.redirect,'manual')
    assert(opt.signal)
    const kinds=['solana','solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp'].map(network=>({network,extra:{feePayer:mainnet}}))
    return Response.json({kinds})
  })
  const h=tick(row)
  assert.equal(h.sources.find(s=>s.project==='payai').claims,1)
  assert.equal(currentPayer(h).state,'seen')
  assert.equal(h.history.find(s=>s.project==='payai'&&s.role==='signer').state,'held')
})
test('migrated roster keeps old evidence, never fetches obsolete links and isolates disclosures',async()=>{
  checkHistory(initial)
  assert.throws(()=>checkHistory({...initial,sources:initial.sources.slice(1)}))
  assert.equal(targets.filter(x=>x.project==='dexter').length,1)
  assert.equal(targets.find(x=>x.project==='meridian').url,'https://api.mrdn.finance/v1/supported')
  await assert.rejects(collect({project:'meridian',url:'https://api.mrdn.finance/supported'}),/not allowed/)
  const entries=await Promise.all(targets.map(t=>collect(t,async()=>t.project==='anyspend'
    ?Response.json({kinds:['abstract','arbitrum','avalanche','base','bsc','ethereum','optimism','polygon','eip155:8453']
      .map(network=>({network,extra:{facilitatorAddress:base}}))})
    :new Response(null,{status:404}))))
  const current=advance(initial,{observed:'2026-12-29',endpoints:entries})
  checkHistory(current)
  assert(current.history.filter(r=>r.project==='dexter').every(r=>r.state==='held'))
  assert.equal(current.sources.find(r=>r.project==='meridian').problem,'path-unavailable')
  const r=report(current,tables)
  assert.equal(r.rows.filter(x=>x.observed&&x.scope==='mainnet'&&x.role==='facilitatorAddress').length,8)
  assert.equal(r.candidates.length,0)
})
test('unavailable sources keep a bounded diagnostic without exposing the response',async()=>{
  for(const [http,kind] of [[308,'redirect'],[403,'access-required'],[429,'rate-limit'],[503,'upstream-error']])
    assert.equal((await collect(endpoint,()=>new Response(null,{status:http}))).problem,kind)
  assert.equal((await collect(endpoint,()=>{throw new Error('test',{cause:{code:'ENOTFOUND'}})})).problem,'dns')
})
