import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inspectFeeds,notificationPlan} from './core.mjs'
import {mainnetPayaiPayers,inspectPayaiSolana} from './coverage.mjs'
import {healthyFeeds} from './fixtures/healthy-feeds.mjs'
import {dailyMembership} from '../../scripts/dune/owned/registry-lib.mjs'

const read=f=>readFileSync(new URL('../../scripts/dune/owned/'+f,import.meta.url),'utf8')
const manifest=JSON.parse(read('manifest.json'))
const legacy=healthyFeeds().payaiSupported.kinds[0].extra.feePayer
const current='CjNFTjvBhbJJd2B5ePPMHRLx1ELZpa8dwQgGL727eKww'
const main='solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp'
const dev='solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1'
const kind=(network,feePayer)=>({network,extra:{feePayer}})
test('only explicit mainnet payers, preserving case and ignoring generic signers',()=>{
  const reference={kinds:[kind('solana',legacy),kind(main,legacy),kind(dev,current)],signers:{'solana:*':[current]}}
  assert.deepEqual(mainnetPayaiPayers(reference),[legacy])
  for(const kinds of [[],[kind(dev,legacy)],[kind('solana:*',legacy)],[kind(main,'0'.repeat(44))],
      [kind(main,'1'.repeat(44))],[kind('solana',legacy),kind(main,undefined)]])
    assert.equal(mainnetPayaiPayers({kinds}),null)
})
test('bind monitor coverage to the published daily version and generated SQL',()=>{
  const data=healthyFeeds().canonical
  for(const q of [manifest.queries.x402Daily,manifest.dailyAlternative]){
    const version=q.registryVersion??manifest.version
    const reviewed=dailyMembership(read(q.generated)).filter(r=>r.chain==='solana'&&r.project==='PayAI').map(r=>r.address)
    assert.deepEqual(reviewed,[legacy])
    data.x402.dailyCoverage={registryVersion:version}
    assert.deepEqual(inspectPayaiSolana(data,{kinds:reviewed.map(a=>kind(main,a))}).issues,[])
    const reference={kinds:[kind(main,current),kind(main,legacy)]}
    assert.equal(inspectPayaiSolana(data,reference).issues[0].id,'registry.payaiSolana')
  }
  data.x402.dailyCoverage={registryVersion:'unknown'}
  assert.equal(inspectPayaiSolana(data,healthyFeeds().payaiSupported).issues[0].id,'registry.payaiVersion')
})
test('a failed reference preserves a known gap without changing the feed or repeating mail',()=>{
  const now=Date.parse('2026-10-22T05:00:00Z'), f=healthyFeeds()
  const original=structuredClone(f.canonical)
  f.payaiSupported={kinds:[kind(main,current),kind(dev,legacy)]}
  const gap=inspectFeeds(f,{},now)
  assert.deepEqual(gap.issues.map(i=>i.id),['registry.payaiSolana'])
  const first=notificationPlan({},gap.issues,now)
  assert.equal(first.kind,'alert')
  assert.equal(notificationPlan({notifiedIds:first.ids,lastSentAt:new Date(now).toISOString()},gap.issues,now),null)
  f.payaiSupported={error:'timeout'}
  const unavailable=inspectFeeds(f,gap.observations,now)
  assert.deepEqual(unavailable.issues.map(i=>i.id).sort(),['registry.payaiReference','registry.payaiSolana'])
  assert.deepEqual(unavailable.observations['registry.payaiSolana'],[current])
  f.payaiSupported=healthyFeeds().payaiSupported
  assert.deepEqual(inspectFeeds(f,unavailable.observations,now).issues,[])
  assert.deepEqual(f.canonical,original)
})
