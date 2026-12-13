// Exercise the generated joins locally without sending SQL to Dune.
import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {dailyVersion,celoFrom} from '../dune/daily-revision.mjs'
import {dailyMembership} from '../dune/owned/registry-lib.mjs'

const read=f=>readFileSync(new URL('../dune/owned/'+f,import.meta.url),'utf8')
const manifest=JSON.parse(read('manifest.json'))
const active=manifest.queries.x402Daily
const signer='0x0d74d5cefd2e7f24e623330ebe3d8d4cb45ffb48'
const sql=read(active.generated)
test('the Celo revision keeps all previous daily memberships and the pinned chain',()=>{
  assert.equal(active.registryVersion,dailyVersion)
  assert.equal(active.queryId,8748139)
  assert.equal(manifest.dailyAlternative.generated,'generated/x402Daily.sql')
  assert.equal(active.generated,'generated/x402DailyV3.sql')
  const current=dailyMembership(sql),prior=dailyMembership(read('generated/x402Daily.sql'))
  assert.deepEqual(current.filter(x=>!x.added),prior)
  assert.deepEqual(current.filter(x=>x.address===signer),[{address:signer,project:'Celo',chain:'celo',added:true}])
})
test('production daily SQL filters wrong chain, failed, out-of-window and partial days',()=>{
  const db=new DatabaseSync(':memory:')
  try {
    db.function('date_trunc',(_,ts)=>ts.slice(0,10))
    db.exec(`ATTACH ':memory:' AS evms; ATTACH ':memory:' AS tokens_solana;
      CREATE TABLE evms.transactions(block_time TEXT,"from" TEXT,blockchain TEXT,success INT);
      CREATE TABLE tokens_solana.transfers(block_time TEXT,tx_signer TEXT);`)
    const insert=db.prepare('INSERT INTO evms.transactions VALUES (?,?,?,?)')
    insert.run('2026-12-11',signer,'celo',1)
    insert.run(celoFrom,signer,'base',1)
    insert.run(celoFrom,signer,'celo',0)
    insert.run(celoFrom,signer,'celo',1)
    insert.run(celoFrom+' 23:59:59',signer,'celo',1)
    insert.run('2026-12-13',signer,'celo',1)
    insert.run('2026-12-05','0xb2bd29925cbbcea7628279c91945ca5b98bf371b','base',1)
    insert.run(celoFrom,'0x103040545ac5031a11e8c03dd11324c7333a13c7','celo',1)
    // Translate Trino literals, VALUES aliases and aggregate syntax only.
    const local=sql.replace(/0x[0-9a-fA-F]{40}/g,a=>"'"+a.toLowerCase()+"'")
      .replace(/\(\s*VALUES(.*?)\)\s+(?:AS )?(?:t|added|additions)\(address, project, blockchain(, added)?\)/gs,
        (_,rows,added)=>'(SELECT column1 address, column2 project, column3 blockchain'+(added?',column4 added':'')+' FROM (VALUES'+rows+'))')
      .replaceAll("CAST('{{window_start}}' AS TIMESTAMP)","'2026-12-05'")
      .replaceAll('CAST(current_date AS TIMESTAMP)',"'2026-12-13'")
      .replaceAll("TIMESTAMP '","'").replaceAll('count_if(','sum(')
    const result=db.prepare(local).all()
    assert.deepEqual(result.map(r=>[r.period,r.project,r.txs,r.added_txs,r.daily_version]),[
      [celoFrom,'Celo',2,2,dailyVersion],[celoFrom,'Ultravioleta DAO',1,0,dailyVersion],
      ['2026-12-05','PayAI',1,1,dailyVersion]])
  } finally { db.close() }
})
