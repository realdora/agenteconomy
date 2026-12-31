import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {legacy,mainnet,quest,usdcMint} from '../dune/owned/scope-review.mjs'
import {impactSql} from '../dune/owned/scope-impact.mjs'

const args=['2026-12-13','2026-12-14','2026-12-15']
const sql=impactSql(...args)
const lite=q=>q.replaceAll("TIMESTAMP '","'").replaceAll(quest,"'"+quest+"'")
test('review horizon is bounded and entirely before the proposed change',()=>{
  for(const d of ['2026-12-14','2026-12-15','2026-12-32','2026-12-10',null])
    assert.throws(()=>impactSql(d,...args.slice(1)))
  assert.throws(()=>impactSql(args[0],args[1],args[0]))
  assert.match(sql.payaiImpact,/block_time >= TIMESTAMP '2026-12-07'/)
  assert.match(sql.questflowImpact,/block_time >= TIMESTAMP '2026-12-09'/)
  for(const s of Object.values(sql))assert.match(s,/block_time < TIMESTAMP '2026-12-14'/)
  assert.equal(sql.payaiImpact.split('FROM tokens_solana.transfers').length,2)
})
test('paired signer audit separates current rows, distinct signatures, eligible legs and unpriced volume',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec("ATTACH ':memory:' AS tokens_solana; CREATE TABLE tokens_solana.transfers(block_time,tx_signer,tx_id,token_mint_address,amount,amount_usd,from_token_account,to_token_account)")
  const add=db.prepare('INSERT INTO tokens_solana.transfers VALUES(?,?,?,?,?,?,?,?)')
  for(const [signer,tx,usd,dest,mint=usdcMint,day=args[0]] of [
    [legacy,'a',1,'b'],[legacy,'a',null,'c'],[legacy,'b',1,'a'],[legacy,'c',1,'b','wrong'],
    [mainnet,'d',null,'b'],[mainnet,'e',1,'a'],[mainnet,'f',1,'b',usdcMint,args[1]],
    ['other','g',2,'b']
  ])add.run(day,signer,tx,mint,1,usd,'a',dest)
  const rows=db.prepare(lite(sql.payaiImpact)).all()
  assert.equal(rows.length,2)
  assert.deepEqual(rows.map(r=>Object.values(r)),[
    [args[0],legacy,4,4,3,3,1,1,2,2,1,1],
    [args[0],mainnet,2,0,0,null,0,1,1,1,null,1]
  ])
})
test('Polygon control keeps empty days, both unmatched sides and multiple legs without multiplying transactions',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec("ATTACH ':memory:' AS evms; ATTACH ':memory:' AS tokens; CREATE TABLE evms.transactions(block_time, blockchain, hash, \"from\", success); CREATE TABLE tokens.transfers(block_time, blockchain, tx_hash, tx_from, amount_usd)")
  const tx=db.prepare('INSERT INTO evms.transactions VALUES(?,?,?,?,?)')
  const leg=db.prepare('INSERT INTO tokens.transfers VALUES(?,?,?,?,?)')
  const d=args[0]
  tx.run('2026-12-09','polygon','control','other',1)
  tx.run(d,'polygon','a',quest,1)
  tx.run(d,'polygon','b',quest,1)
  tx.run(d,'polygon','c',quest,0)
  tx.run(d,'base','d',quest,1)
  for(const [id,n] of [['a',3],['a',null],['x',4]])leg.run(d,'polygon',id,quest,n)
  leg.run(d,'base','d',quest,10)
  const rows=db.prepare(lite(sql.questflowImpact)).all()
  assert.deepEqual(rows.map(r=>Object.values(r)),[
    ['2026-12-09',1,0,0,null,null,0,0],[d,3,2,2,7,1,1,1]
  ])
})
