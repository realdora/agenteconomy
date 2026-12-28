import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { candidateSql,validateRegistry,quest,mainnet,legacy,usdcMint } from '../dune/owned/scope-review.mjs'
import { dailyMembership } from '../dune/owned/registry-lib.mjs'
const read = name => readFileSync(new URL('../dune/owned/'+name,import.meta.url),'utf8')
const manifest=JSON.parse(read('manifest.json'))
const query=name=>read(manifest.queries[name].generated)
const boundary='2026-12-14'
const disallowed=[
  ['other-mint',10,'a','b','wrong-token'],[null,10,'a','b','native'],
  [usdcMint,0,'a','b','zero'],[usdcMint,1,'a','a','self'],
  [usdcMint,null,'a','b','no-amount'],[usdcMint,5,null,'b','no-source'],
  [usdcMint,1,'a',null,'no-destination'],[usdcMint,3,'a','b',null],
  [usdcMint,2,'a','b',''],[usdcMint,2,'','b','blank-source']
]

test('all four pinned address lists parse and reject new typos or duplicate keys',()=>{
  const sizes={'6054244':96,'6057445':103,'6084776':7,'6148921':9}
  for(const [id,r] of Object.entries(manifest.registries))
    assert.equal(validateRegistry(read(r.file),{frozen:true}),sizes[id])
  const q=read('registries/6054244.sql')
  assert.throws(()=>validateRegistry(q),/polgyon/)
  assert.throws(()=>validateRegistry(q.replace("'base'","'baes'"),{frozen:true}),/baes/)
  assert.throws(()=>validateRegistry(q+"\nSELECT '"+mainnet+"', 'PayAI', 'solaan', true",{frozen:true}),/solaan/)
  assert.throws(()=>validateRegistry(q+'\n'+q,{frozen:true}),/Duplicate/)
})
test('only the proposed queries add PayAI mainnet while keeping the legacy signer',()=>{
  for (const name of ['x402Daily','x402Cumulative','x402Chains']) {
    const current=query(name)
    assert.ok(!current.includes(mainnet))
    const proposed=candidateSql(name,current,boundary)
    assert.ok(proposed.includes(mainnet) && proposed.includes(legacy))
    assert.ok(proposed.includes("TIMESTAMP '2026-12-14'"))
    assert.throws(()=>candidateSql(name,proposed,boundary),/already/)
    if (name==='x402Cumulative') assert.ok(proposed.includes(`WHEN tx_signer IN ('${legacy}', '${mainnet}') THEN 'PayAI'`))
  }
  assert.throws(()=>candidateSql('x402Daily',query('x402Daily'),'2026-12-11'))
  const cumulative=query('x402Cumulative')
  const row="('questflow', "+quest+", 'polygon')"
  assert.throws(()=>candidateSql('x402Cumulative',cumulative.replace(row,row.replace('polygon','base')),boundary),/Questflow/)
  assert.throws(()=>candidateSql('x402Cumulative',cumulative.replace("ELSE 'Other'", "WHEN tx_from = "+quest+" THEN 'Questflow' ELSE 'Other'"),boundary),/Questflow/)
})
test('review SQL enforces the same start date for both new daily memberships',()=>{
  const sql=candidateSql('x402Daily',query('x402Daily'),boundary)
  const rows=dailyMembership(sql)
  assert.equal(rows.filter(r=>r.address===quest && r.chain==='polygon').length,1)
  assert.equal(rows.filter(r=>r.project==='PayAI' && r.chain==='solana').length,2)
  const db=new DatabaseSync(':memory:')
  try {
    db.function('date_trunc',(_,ts)=>ts.slice(0,10))
    db.exec(`ATTACH ':memory:' AS evms; ATTACH ':memory:' AS tokens_solana;
      CREATE TABLE evms.transactions(block_time TEXT,"from" TEXT,blockchain TEXT,success INT);
      CREATE TABLE tokens_solana.transfers(block_time TEXT,tx_signer TEXT,tx_id TEXT,
        token_mint_address TEXT,amount INT,from_token_account TEXT,to_token_account TEXT);`)
    const tx=db.prepare('INSERT INTO evms.transactions VALUES (?,?,?,?)')
    const sol=db.prepare('INSERT INTO tokens_solana.transfers VALUES (?,?,?,?,?,?,?)')
    for (const day of ['2026-12-13',boundary,'2026-12-15']) {
      tx.run(day,quest,'polygon',1)
      tx.run(day,quest,'polygon',0)
      tx.run(day,quest,'base',1)
      sol.run(day,legacy,'A',usdcMint,10,'a','b')
      sol.run(day,legacy,'A',usdcMint,20,'a','c')
      sol.run(day,mainnet,'B',usdcMint,10,'a','b')
      sol.run(day,mainnet,'B',usdcMint,10,'a','c')
      sol.run(day,mainnet,'C',usdcMint,10,'a','b')
      for (const [mint,amount,src,dst,id] of disallowed) {
        sol.run(day,legacy,id,mint,amount,src,dst)
        sol.run(day,mainnet,id,mint,amount,src,dst)
      }
    }
    // Control for unrelated Solana scope. Two unpriced native legs still count as two rows.
    const coinbase=rows.find(r=>r.project==='Coinbase'&&r.chain==='solana').address
    for(let i=0;i<2;i++)sol.run(boundary,coinbase,'control',null,1,null,null)
    const local=sql.replace(/0x[0-9a-fA-F]{40}/g,a=>"'"+a.toLowerCase()+"'")
      .replace(/\(\s*VALUES(.*?)\)\s+(?:AS )?(?:t|added|additions)\(address, project, blockchain(, added)?\)/gs,
        (_,rows,added)=>'(SELECT column1 address, column2 project, column3 blockchain'+(added?',column4 added':'')+' FROM (VALUES'+rows+'))')
      .replaceAll("CAST('{{window_start}}' AS TIMESTAMP)","'2026-12-13'")
      .replaceAll('CAST(current_date AS TIMESTAMP)',"'2026-12-15'")
      .replaceAll("TIMESTAMP '","'").replaceAll('count_if(','sum(')
    assert.deepEqual(db.prepare(local).all().map(r=>[r.period,r.project,r.txs,r.added_txs]),
      [[boundary,'PayAI',3,2],[boundary,'Coinbase',2,0],[boundary,'Questflow',1,1],['2026-12-13','PayAI',2+disallowed.length,0]])
  } finally { db.close() }
})

test('cumulative and by-chain candidates count a batch once and keep its volume',()=>{
  const db=new DatabaseSync(':memory:')
  try {
    db.function('date_trunc',(_,ts)=>ts.slice(0,10))
    db.exec(`ATTACH ':memory:' AS tokens_solana;
      CREATE TABLE tokens_solana.transfers(block_time TEXT,tx_signer TEXT,tx_id TEXT,amount_usd INT,
        token_mint_address TEXT,amount INT,from_token_account TEXT,to_token_account TEXT);`)
    const insert=db.prepare('INSERT INTO tokens_solana.transfers VALUES (?,?,?,?,?,?,?,?)')
    const tx=(day,payer,id,usd)=>insert.run(day,payer,id,usd,usdcMint,usd,'a','b')
    for (const day of ['2026-12-13',boundary,'2026-12-15']) {
      tx(day,legacy,'A',1)
      tx(day,mainnet,'B',2)
      tx(day,mainnet,'B',3)
      tx(day,'unrelated','C',5)
      if(day===boundary){
        for(const [mint,amount,src,dst,id] of disallowed){
          for(const payer of [mainnet,legacy])insert.run(day,payer,id,91,mint,amount,src,dst)
        }
      }
    }
    const local=sql=>sql.replace(/\) AS t\(facilitator, address, chain\)/g,')')
      .replace(/SELECT facilitator, address, chain\s+FROM \(VALUES/g,'SELECT column1 facilitator, column2 address, column3 chain FROM (VALUES')
      .replaceAll("CAST('{{window_start}}' AS TIMESTAMP)","'2026-12-13'")
      .replaceAll('CAST(current_date AS TIMESTAMP)',"'2026-12-15'")
      .replaceAll("TIMESTAMP '","'")
    const cum=candidateSql('x402Cumulative',query('x402Cumulative'),boundary)
    const fragment=cum.slice(cum.indexOf('solana_transfers AS ('),cum.indexOf('all_transfers AS (')).trim().slice(0,-1)
    const group=cum.slice(cum.lastIndexOf('SELECT\n    date_trunc')).replace('FROM all_transfers','FROM solana_transfers')
    const result=db.prepare(local('WITH '+fragment+' '+group)).all()
    assert.deepEqual(result.map(r=>[r.day,r.facilitator,r.total_txn,r.total_vol]),[
      ['2026-12-15','PayAI',2,6],[boundary,'PayAI',2,6],['2026-12-13','PayAI',1,1]
    ])
    const chains=candidateSql('x402Chains',query('x402Chains'),boundary)
    const registry=chains.slice(chains.indexOf('sol_registry AS ('),chains.indexOf('counts AS (')).trim().slice(0,-1)
    const part=chains.slice(chains.lastIndexOf('SELECT CAST(date_trunc'),chains.lastIndexOf(' GROUP BY 1,2')+13)
      .replace("CAST(date_trunc('day', block_time) AS DATE)","date_trunc('day', block_time)")
    const byChain=db.prepare(local('WITH '+registry+' '+part+' ORDER BY 1')).all()
    assert.deepEqual(byChain.map(r=>[r.day,r.total_txn]),[['2026-12-13',1],[boundary,2]])
  } finally { db.close() }
})

test('PayAI can be reviewed without changing the existing Polygon scope or labelling native transfers',()=>{
  const pay=name=>candidateSql(name,query(name),boundary,'payai-only')
  const daily=pay('x402Daily')
  assert.ok(daily.includes(boundary+'-daily-v3.2-payai'))
  assert.ok(!daily.toLowerCase().includes(quest))
  const original=dailyMembership(query('x402Daily'))
  assert.deepEqual(dailyMembership(daily),[
    ...original.filter(r=>r.chain!=='polgyon'),
    {address:mainnet,project:'PayAI',chain:'solana',added:true}
  ])
  const cum=pay('x402Cumulative')
  const evmPart=sql=>sql.slice(sql.indexOf('evm_transfers AS ('),sql.indexOf('solana_transfers AS ('))
  assert.ok(evmPart(cum).toLowerCase().includes(quest))
  assert.equal(evmPart(cum),evmPart(query('x402Cumulative')))
  assert.equal(cum.slice(cum.indexOf('solana_transfers AS (')),
    candidateSql('x402Cumulative',query('x402Cumulative'),boundary).split(/(?=solana_transfers AS \()/).at(-1))
  assert.equal(pay('x402Chains'),candidateSql('x402Chains',query('x402Chains'),boundary))
  assert.throws(()=>candidateSql('x402Daily',query('x402Daily'),boundary,'unknown'),/scope/)
})
test('public PayAI coverage follows three independently pinned definitions, without mutating totals',async()=>{
  const {payaiCoverage,payaiScopeMismatch}=await import('../dune/payai-coverage.mjs')
  const ids=['x402Daily','x402Cumulative','x402Chains']
  const d={x402:{coverage:{registryVersion:manifest.version},dailyCoverage:{registryVersion:manifest.queries.x402Daily.registryVersion}},
    meta:{queries:manifest.queries},sources:ids.map(id=>({queryId:manifest.queries[id].queryId,
      definitionVersion:manifest.queries[id].registryVersion??manifest.version}))}
  const before=JSON.stringify(d)
  const audit=payaiCoverage(d)
  for(const id of ids) {
    const source=query(id)
    assert.ok(source.includes(legacy) && !source.includes(mainnet))
    assert.deepEqual(audit.queries[id].signers,[legacy])
    assert.equal(audit.queries[id].status,'excluded')
  }
  assert.equal(JSON.stringify(d),before)
  assert.equal(payaiScopeMismatch(d),false)
  assert.equal(payaiScopeMismatch({...d,sources:[...d.sources,d.sources[2]]}),true)
  assert.equal(payaiScopeMismatch({...d,sources:d.sources.slice(0,2)}),true)
  d.x402.payaiSolanaCoverage=audit
  assert.equal(payaiScopeMismatch(d),false)
  d.sources[0].definitionVersion='new'
  assert.equal(payaiScopeMismatch(d),true)
  assert.equal(payaiCoverage(d).queries.x402Daily.status,'unverified')
  assert.equal(payaiCoverage(d).queries.x402Chains.status,'excluded')
})
