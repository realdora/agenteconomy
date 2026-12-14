import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {questflowCandidate,version} from '../dune/owned/questflow.mjs'
import {dailyMembership} from '../dune/owned/registry-lib.mjs'

const read=name=>readFileSync(new URL('../dune/owned/'+name,import.meta.url),'utf8')
const {queries}=JSON.parse(read('manifest.json'))
const daily=read(queries.x402Daily.generated), cumulative=read(queries.x402Cumulative.generated)

test('Questflow repair leaves the active contract, all other senders and cutoffs intact',()=>{
  assert.equal(queries.x402Daily.queryId,8748139)
  assert.equal(createHash('sha256').update(daily).digest('hex'),queries.x402Daily.sqlSha256)
  const staged=read('candidates/x402DailyQuestflow.sql')
  assert.equal(questflowCandidate(daily,cumulative),staged)
  assert.equal(staged,daily.replace("'polgyon'","'polygon'").replaceAll(queries.x402Daily.registryVersion,version))
  const members=dailyMembership(staged)
  assert.ok(members.some(m=>m.project==='Celo'&&m.added))
  assert.equal(members.filter(m=>m.project==='Questflow'&&m.chain==='polygon'&&m.address.startsWith('0x4a288')).length,1)
  assert.ok(!staged.includes('polgyon'))
})
test('unverified or conflicting registrations cannot generate a repair',()=>{
  const entry=daily.split('\n').find(row=>row.includes('polgyon'))
  for(const sql of [daily+entry,daily+entry.replace('polgyon','polygon'),daily.replace('polgyon','polygon')])
    assert.throws(()=>questflowCandidate(sql,cumulative),/Review/)
  assert.throws(()=>questflowCandidate(daily,''),/Review/)
})
