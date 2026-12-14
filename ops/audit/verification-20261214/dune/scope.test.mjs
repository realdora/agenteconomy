// Replay only the frozen queries. SQLite maps address literals to normalized text.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {posix} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {test} from 'node:test'
import {candidateSql,mainnet,quest} from '../../../../scripts/dune/owned/scope-review.mjs'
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
    .replaceAll('CAST(current_date AS TIMESTAMP)',"'2026-12-15'")
    .replaceAll('CAST(current_date AS VARCHAR)',"'2026-12-15'")
    .replaceAll("TIMESTAMP '","'").replaceAll('count_if(','sum(')
}

test('replay the measured senders through the frozen daily, cumulative and chain SQL',()=>{
  const db=new DatabaseSync(':memory:')
  try{
    db.function('date_trunc',(_,ts)=>ts.slice(0,10))
    db.exec(`ATTACH ':memory:' AS tokens; ATTACH ':memory:' AS evms; ATTACH ':memory:' AS tokens_solana;
      CREATE TABLE tokens.transfers(block_time TEXT, blockchain TEXT, tx_from TEXT, tx_hash TEXT, amount_usd REAL);
      CREATE TABLE tokens_solana.transfers(block_time TEXT, tx_signer TEXT, tx_id TEXT, amount_usd REAL);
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

    // Synthetic date for count semantics only. None of these rows are evidence of activity on the 14th.
    add(from,'polygon',quest,'synthetic-questflow',1)
    const sol=db.prepare('INSERT INTO tokens_solana.transfers VALUES (?,?,?,NULL)')
    for(const r of archive('payai').result.rows){
      for(let i=0;i<r.transfer_rows;i++)sol.run(from,mainnet,r.tx_id)
    }
    assert.deepEqual(sql('x402Daily'),[])
    assert.deepEqual(sql('x402Daily',true).map(r=>[r.project,r.txs]),[['PayAI',3131],['Questflow',1]])
    for(const proposed of [false,true]){
      const group=sql('x402Cumulative',proposed).filter(r=>r.day===from)
      assert.deepEqual(group.map(r=>[r.facilitator,r.total_txn]),proposed?[['PayAI',3119],['Other',1]]:[['Other',1]])
      assert.deepEqual(sql('x402Chains',proposed).filter(r=>r.day===from).map(r=>[r.blockchain,r.total_txn]),
        proposed?[['polygon',1],['solana',3119]]:[['polygon',1]])
    }
  }finally{db.close()}
})
