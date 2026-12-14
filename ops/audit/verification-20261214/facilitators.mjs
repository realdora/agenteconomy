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
// The imported observations are an independent sample. Keep timestamps and
// signer evidence separate. Merge only the endpoint inventory by exact URL.
// Keep wildcard EVM declarations, devnet addresses and explicit mainnet apart.
const {mainnet:payaiMainnet,legacy,quest}=await import('../../../scripts/dune/owned/scope-review.mjs')
const load=file=>JSON.parse(readFileSync(new URL(file,import.meta.url)))
const endpoints=load('supported.json').endpoints
const old=load('../verification-20261212/registry-observations.json').sources
const daily=registry
const entry=project=>endpoints.find(r=>r.project===project)
const address=(chain,a)=>daily.find(r=>r.chain===chain && r.address===(a.startsWith('0x')?a.toLowerCase():a))
const solNetwork='solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp'
const payer=(project,network=solNetwork)=>entry(project).payers.find(([n])=>n===network)?.[1]
assert.deepEqual(endpoints.slice(0,34).map(r=>r.url),old.map(r=>r.url))
assert.equal(endpoints.length,36)
assert.equal(endpoints.filter(r=>r.sha256).length,15)
assert.equal(new Set(daily.map(r=>r.chain+'/'+r.address)).size,129)
assert.equal(address('polgyon',quest)?.project,'Questflow')
assert.equal(entry('questflow').sha256,undefined)
assert.equal(payer('payai'),payaiMainnet)
assert.equal(payer('payai','solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1'),legacy)
assert.equal(address('solana',payaiMainnet),undefined)
assert.equal(address('solana',legacy)?.project,'PayAI')
for (const project of ['daydreams','openfacilitator','ultravioletadao'])
  assert.equal(address('solana',payer(project))?.project.toLowerCase().replaceAll(' ',''),project)
assert.equal(entry('payai').signers['eip155:*'].length,15)
assert.equal(entry('payai').signers['eip155:*'].filter(a=>address('base',a)?.project==='PayAI').length,2)
assert.equal(address('base',entry('fluxa').signers['eip155:8453'][0])?.project,'xEcho')
assert.equal(address('celo',entry('celo').signers['eip155:42220'][0])?.project,'Celo')
const polygon=[old.find(r=>r.project==='polygon'),entry('polygon')].flatMap(e=>e.signers['eip155:137'])
assert.equal(new Set(polygon.map(a=>a.toLowerCase())).size,16)
assert.equal(daily.filter(r=>r.project==='Polygon').length,24)
for(const a of polygon) assert.equal(address('polygon',a)?.project,'Polygon')
const sample=load('solana-samples.json')
assert.ok(sample.genesis.startsWith(solNetwork.slice(7)))
for(const project of ['anyspend','dexter']){
  const a=payer(project) || payer(project,'solana')
  const s=sample.samples.find(r=>r.payer===a)
  assert.ok(s?.signer && s.success && s.types.length)
  assert.equal(address('solana',a),undefined)
}

const urls=new Set([...rows,...endpoints].map(row=>row.url))
assert.equal(urls.size,37)
assert.deepEqual(endpoints.filter(r=>!rows.some(x=>x.url===r.url)).map(r=>r.project),['dexter'])
assert.deepEqual(rows.filter(r=>!endpoints.some(x=>x.url===r.url)).map(r=>r.project),['coinbase'])
summary.inventory={observations:rows.length+endpoints.length,sharedURLs:rows.length+endpoints.length-urls.size,distinctURLs:urls.size}
console.log(JSON.stringify(process.argv.includes('--details',3)?{summary,claims,missingPayers}:summary,null,2))
