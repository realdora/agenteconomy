// Replay only the frozen queries. SQLite maps address literals to normalized text.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {posix} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {test} from 'node:test'
import {candidateSql,mainnet,quest,usdcMint} from '../../../../scripts/dune/owned/scope-review.mjs'
import {archive} from './verify.mjs'

const frozen=f=>execFileSync('git',['show','74679a1:'+posix.join('scripts/dune/owned',f)],
  {cwd:new URL('.',import.meta.url),encoding:'utf8'})
const {queries}=JSON.parse(frozen('manifest.json'))
const from='2026-12-14'
function sqlite(sql){
  return sql.replace(/0x[0-9A-Fa-f]{40}/g,a=>"'"+a.toLowerCase()+"'")
    .replace(/\(\s*VALUES(.*?)\)\s+(?:AS )?(?:t|added|additions)\(([_a-z, ]+)\)/gs,
      (_,values,columns)=>'(SELECT '+columns.split(',').map((c,i)=>'column'+(i+1)+' '+c.trim()).join(',')+
        ' FROM (VALUES'+values+'))')
    .replaceAll("CAST(date_trunc('day', block_time) AS DATE)","date_trunc('day', block_time)")
    .replaceAll("CAST('{{window_start}}' AS TIMESTAMP)","'2026-12-09'")
    .replaceAll('CAST(current_date AS TIMESTAMP)',"'2026-12-21'")
    .replaceAll('CAST(current_date AS VARCHAR)',"'2026-12-21'")
    .replaceAll("TIMESTAMP '","'").replaceAll('count_if(','sum(')
}

test('replay the measured senders through the frozen daily, cumulative and chain SQL',()=>{
  const db=new DatabaseSync(':memory:')
  try{
    db.function('date_trunc',(_,ts)=>ts.slice(0,10))
    db.exec(`ATTACH ':memory:' AS tokens; ATTACH ':memory:' AS evms; ATTACH ':memory:' AS tokens_solana;
      CREATE TABLE tokens.transfers(block_time TEXT, blockchain TEXT, tx_from TEXT, tx_hash TEXT, amount_usd REAL);
      CREATE TABLE tokens_solana.transfers(block_time TEXT, tx_signer TEXT, tx_id TEXT, amount_usd REAL,
        token_mint_address TEXT, amount INT, from_token_account TEXT, to_token_account TEXT);
      CREATE TABLE evms.transactions(block_time TEXT, blockchain TEXT, "from" TEXT, success INT);`)
    const insert=db.prepare('INSERT INTO tokens.transfers VALUES (?,?,?,?,?)')
    const tx=db.prepare('INSERT INTO evms.transactions VALUES (?,?,?,1)')
    const add=(time,chain,sender,id,usd)=>{
      tx.run(time,chain,sender)
      insert.run(time,chain,sender,id,usd)
    }
    const statements=new Map()
    const sql=(name,proposed=false)=>{
      const key=name+'/'+proposed
      if(!statements.has(key)){
        const q=frozen(queries[name].generated)
        statements.set(key,db.prepare(sqlite(proposed?candidateSql(name,q,from):q)))
      }
      return statements.get(key).all()
    }
    for(const t of archive('ultra').result.rows)
      add(t.block_time,t.blockchain,'0x103040545ac5031a11e8c03dd11324c7333a13c7',t.txid,t.amount_usd)
    for(const proposed of [false,true]){
      assert.deepEqual(sql('x402Daily',proposed),[])
      assert.deepEqual(sql('x402Cumulative',proposed).map(r=>[r.facilitator,r.total_txn,r.total_vol.toFixed(8)]),
        [['Ultravioleta',17,'0.02999384']])
      assert.deepEqual(sql('x402Chains',proposed).map(r=>[r.blockchain,r.total_txn]),[['arbitrum',3],['ethereum',14]])
    }

    // Synthetic fixtures. Before the boundary and on other networks the old
    // "Other" label stays. Multiple transfer legs must not multiply the count.
    add('2026-12-13 23:59:59','polygon',quest,'q-before',2)
    add(from+' 00:00:00','polygon',quest,'q-after',3)
    insert.run(from+' 00:00:00','polygon',quest,'q-after',5)
    add(from,'base',quest,'q-elsewhere',7)
    for(const proposed of [false,true]){
      const group=sql('x402Cumulative',proposed)
      const previous=group.filter(r=>r.day<from&&r.facilitator==='Other')
      assert.deepEqual(previous.map(r=>[r.total_txn,r.total_vol]),[[1,2]])
      const result=group.filter(r=>r.day===from).map(r=>[r.facilitator,r.total_txn,r.total_vol]).sort()
      assert.deepEqual(result,proposed?[['Other',1,7],['Questflow',1,8]]:[['Other',2,15]])
      assert.deepEqual(sql('x402Chains',proposed).filter(r=>r.day===from).map(r=>[r.blockchain,r.total_txn]),
        [['base',1],['polygon',1]])
    }
    assert.deepEqual(sql('x402Daily'),[])
    assert.deepEqual(sql('x402Daily',true).map(r=>[r.period,r.project,r.txs,r.added_txs]),[[from,'Questflow',1,1]])

    // Shift each archived day by nine days solely to exercise the forward rule.
    // The Dune diagnostic has one USDC row per returned signature. No USD price
    // was requested. Keep USD NULL and reconcile USDC in integer micro-units.
    const sol=db.prepare('INSERT INTO tokens_solana.transfers VALUES (?,?,?,NULL,?,?,?,?)')
    const expected=new Map()
    const sample=archive('payai').result.rows
    for(const r of sample){
      const day=new Date(Date.parse(r.day)+9*86400000).toISOString().slice(0,10)
      assert.equal(r.usdc_rows,1)
      sol.run(day,mainnet,r.tx_id,usdcMint,Number(r.usdc_units),'a',r.self_rows?'a':'b')
      for(let i=0;i<r.native_rows;i++)sol.run(day,mainnet,r.tx_id,null,1,'a','b')
      if(!r.self_rows&&Number(r.usdc_units)>0)expected.set(day,(expected.get(day)||0)+1)
    }
    const daily=sql('x402Daily',true).filter(r=>r.project==='PayAI')
    const cum=sql('x402Cumulative',true).filter(r=>r.facilitator==='PayAI')
    const chains=sql('x402Chains',true).filter(r=>r.blockchain==='solana')
    assert.deepEqual(sql('x402Daily'),[])
    assert.ok(!sql('x402Cumulative').some(r=>r.facilitator==='PayAI'))
    assert.ok(!sql('x402Chains').some(r=>r.blockchain==='solana'))
    for(const result of [daily,cum,chains])assert.equal(result.length,7)
    for(const [day,count] of expected){
      const entry=daily.find(r=>r.period===day)
      assert.deepEqual([entry.txs,entry.added_txs],[count,count])
      assert.equal(cum.find(r=>r.day===day).total_txn,count)
      assert.equal(chains.find(r=>r.day===day).total_txn,count)
    }
    assert.equal(daily.reduce((n,r)=>n+r.txs,0),2997)
    const transferSql=sqlite(candidateSql('x402Cumulative',frozen(queries.x402Cumulative.generated),from))
    const eligible=transferSql.match(/FROM tokens_solana\.transfers[\s\S]*?(?=\)\s*,\s*all_transfers AS \()/)?.[0]
    assert.ok(eligible,'Missing Solana transfer predicate')
    const filtered=db.prepare('SELECT tx_id, amount '+eligible).all()
    const ref=sample.filter(t=>!t.self_rows&&Number(t.usdc_units)>0)
    assert.deepEqual(filtered.map(r=>r.tx_id).sort(),ref.map(r=>r.tx_id).sort())
    assert.equal(filtered.reduce((n,r)=>n+r.amount,0),140925407)
  }finally{db.close()}
})
