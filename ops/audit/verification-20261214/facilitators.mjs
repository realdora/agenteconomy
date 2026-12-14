// Public evidence only. No HTTP, query execution or registry updates.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {dailyMembership} from '../../../scripts/dune/owned/registry-lib.mjs'
import {mainnetPayaiPayers} from '../../monitor/coverage.mjs'

const read=name=>readFileSync(new URL(name,import.meta.url),'utf8')
const rows=JSON.parse(read('facilitators.json'))
assert.equal(rows.length,36)
assert.equal(new Set(rows.map(r=>r.project)).size,36)
const base='../../../scripts/dune/owned/'
const active=JSON.parse(read(base+'manifest.json')).queries.x402Daily
const sql=read(base+active.generated)
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
assert.equal(sha(sql),active.sqlSha256)
if(process.argv[2]) {
  const name='1432903d10c31d02351d71ea8408cebe20284cb08cde6b00677b3a884e1c64e9'
  const bytes=readFileSync(join(process.argv[2],'production','objects',name+'.blob'))
  assert.equal(sha(bytes),name)
  const observed=JSON.parse(bytes)
  assert.equal(observed.query_id,active.queryId)
  assert.equal(observed.query_sql.trim(),sql.trim())
}
const registry=dailyMembership(sql)
const chains={'8453':'base','1':'ethereum','137':'polygon','42161':'arbitrum',
 '43114':'avalanche_c','42220':'celo','56':'bnb','10':'optimism','999':'hyperevm'}
const mainnet='solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp'
const reviewed=JSON.parse(read('../verification-20261212/payai-solana-summary.json')).address
const payers=mainnetPayaiPayers(rows.find(row=>row.project==='payai'))
assert.ok(payers?.includes(reviewed))
const claims=[]
for(const {project,signers} of rows){
  for(const [network,addresses] of Object.entries(signers??{})){
    const chain=network===mainnet ? 'solana' : network.startsWith('eip155:') ? chains[network.slice(7)] : undefined
    for(const address of addresses){
      const matches=registry.filter(r=>r.chain===chain&&r.address===address).map(r=>r.project)
      const result=!chain?'unresolvedNetwork':!matches.length?'unlisted':
        matches.length===1&&matches[0].toLowerCase().replaceAll(' ','')===project?'matched':'reviewAttribution'
      claims.push({project,network,address,result,matches})
    }
  }
}
const missingPayers=payers.filter(address=>!registry.some(r=>r.project==='PayAI' && r.address===address && r.chain==='solana'))
assert.ok(missingPayers.includes(reviewed))
const summary={endpoints:rows.length,structured:rows.filter(r=>r.signers).length,
  withSigners:new Set(claims.map(c=>c.project)).size,claims:claims.length,
  byResult:Object.fromEntries(['matched','unlisted','reviewAttribution','unresolvedNetwork'].map(key=>[key,claims.filter(r=>r.result===key).length])),
  payaiMissingMainnetPayers:missingPayers.length,observedSQLChecked:!!process.argv[2]}
console.log(JSON.stringify(process.argv.includes('--details',3)?{summary,claims,missingPayers}:summary,null,2))
