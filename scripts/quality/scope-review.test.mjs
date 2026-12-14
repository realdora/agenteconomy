import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { candidateSql,validateRegistry,quest,mainnet,legacy } from '../dune/owned/scope-review.mjs'
import { dailyMembership } from '../dune/owned/registry-lib.mjs'
const read = name => readFileSync(new URL('../dune/owned/'+name,import.meta.url),'utf8')
const manifest=JSON.parse(read('manifest.json'))
const query=name=>read(manifest.queries[name].generated)
const boundary='2026-12-14'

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
      CREATE TABLE tokens_solana.transfers(block_time TEXT,tx_signer TEXT);`)
    const tx=db.prepare('INSERT INTO evms.transactions VALUES (?,?,?,?)')
    const sol=db.prepare('INSERT INTO tokens_solana.transfers VALUES (?,?)')
    for (const day of ['2026-12-13',boundary,'2026-12-15']) {
      tx.run(day,quest,'polygon',1)
      tx.run(day,quest,'polygon',0)
      tx.run(day,quest,'base',1)
      sol.run(day,legacy)
      sol.run(day,mainnet)
      sol.run(day,mainnet)
    }
    const local=sql.replace(/0x[0-9a-fA-F]{40}/g,a=>"'"+a.toLowerCase()+"'")
      .replace(/\(\s*VALUES(.*?)\)\s+(?:AS )?(?:t|added|additions)\(address, project, blockchain(, added)?\)/gs,
        (_,rows,added)=>'(SELECT column1 address, column2 project, column3 blockchain'+(added?',column4 added':'')+' FROM (VALUES'+rows+'))')
      .replaceAll("CAST('{{window_start}}' AS TIMESTAMP)","'2026-12-13'")
      .replaceAll('CAST(current_date AS TIMESTAMP)',"'2026-12-15'")
      .replaceAll("TIMESTAMP '","'").replaceAll('count_if(','sum(')
    assert.deepEqual(db.prepare(local).all().map(r=>[r.period,r.project,r.txs,r.added_txs]),
      [[boundary,'PayAI',3,2],[boundary,'Questflow',1,1],['2026-12-13','PayAI',1,0]])
  } finally { db.close() }
})

test('cumulative and by-chain candidates count a batch once and keep its volume',()=>{
  const db=new DatabaseSync(':memory:')
  try {
    db.function('date_trunc',(_,ts)=>ts.slice(0,10))
    db.exec(`ATTACH ':memory:' AS tokens_solana;
      CREATE TABLE tokens_solana.transfers(block_time TEXT,tx_signer TEXT,tx_id TEXT,amount_usd INT);`)
    const tx=db.prepare('INSERT INTO tokens_solana.transfers VALUES (?,?,?,?)')
    for (const day of ['2026-12-13',boundary,'2026-12-15']) {
      tx.run(day,legacy,'A',1)
      tx.run(day,mainnet,'B',2)
      tx.run(day,mainnet,'B',3)
      tx.run(day,'unrelated','C',5)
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
