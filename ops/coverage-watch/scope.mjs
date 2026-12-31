import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {dailyMembership} from '../../scripts/dune/owned/registry-lib.mjs'
import {mainnetPayaiPayers} from '../monitor/coverage.mjs'

const read = file => readFileSync(new URL('../../scripts/dune/'+file,import.meta.url),'utf8')
const mainnets = new Map(Object.entries({
  1:'ethereum',10:'optimism',56:'bnb',130:'unichain',137:'polygon',143:'monad',
  196:'xlayer',999:'hyperevm',1329:'sei',2741:'abstract',3338:'peaq',
  8453:'base',42161:'arbitrum',42220:'celo',43114:'avalanche_c'
}))
const tests = new Set([97,998,1301,43113,80002,84532,421614,11142220,11155420,11155111,5042002])
const aliases = new Map([
  ['solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp','solana'],
  ['solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1','solana-devnet'],
  ['abstract','eip155:2741'],['arbitrum','eip155:42161'],['avalanche','eip155:43114'],
  ['bsc','eip155:56'],['ethereum','eip155:1'],['optimism','eip155:10'],
  ['stellar:pubnet','stellar'],['base','eip155:8453'],['polygon','eip155:137']
])
const nameOf = s => s.toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^ultravioleta(dao)?$/,'ultravioleta')
const evm = /^0x[0-9a-f]{40}$/i
const sol = s => !!mainnetPayaiPayers({kinds:[{network:'solana',extra:{feePayer:s}}]})

export function normalize(raw,address,role) {
  if(typeof raw!=='string' || !/^[\w*:.-]{1,100}$/.test(raw) ||
    typeof address!=='string' || !/^[\w.:-]{1,160}$/.test(address)) return null
  let network = aliases.get(raw) ?? raw.replace(/:mainnet$/,'').replace(/:testnet$/,'-testnet')
  if(network==='*') network=evm.test(address)?'eip155:*':sol(address)?'solana:*':'*'
  const id = network.match(/^eip155:(\d+)$/)?.[1]
  const test = tests.has(Number(id)) || /-(devnet|testnet)$/.test(network)
  const chain = network==='solana' ? 'solana' : mainnets.get(id)
  const family = network.split(/[:-]/)[0]
  if(family==='eip155' && !evm.test(address)) return null
  if(family==='solana' && !sol(address)) return null
  const scope = test?'test':network.includes('*')?'unspecified':chain?'mainnet':'unmapped'
  return {network,role,address:family==='eip155'?address.toLowerCase():address,scope,chain:chain??null}
}

export function parseRows(key,sql,hash) {
  if(createHash('sha256').update(sql).digest('hex')!==hash) throw Error(key+' SQL hash mismatch')
  const rows=dailyMembership(sql)
  if(key!=='x402Daily') {
    // The legacy tables have the opposite column order and several copies of the same VALUES.
    const re=/\(\s*'([^']+)'\s*,\s*'?(0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})'?\s*,\s*'(\w+)'\s*\)/g
    for(const [,project,address,chain] of sql.matchAll(re)) rows.push({project,address,chain})
  }
  const byKey=new Map()
  for(let {project,address,chain} of rows){
    if(evm.test(address)) address=address.toLowerCase()
    byKey.set([address,nameOf(project),chain].join('|'),{address,project,chain})
  }
  if(![...byKey.values()].some(r=>r.chain==='solana') || !rows.some(r=>r.chain==='base'))
    throw Error('Unrecognized SQL registry layout '+key)
  return [...byKey.values()]
}

export function registries(){
  const m=JSON.parse(read('owned/manifest.json'))
  const baselines=JSON.parse(read('baselines.json'))
  return Object.fromEntries(['x402Daily','x402Cumulative','x402Chains'].map(key=>{
    const q=m.queries[key], frozenThrough=baselines[key==='x402Cumulative'?'x402':key].cutoff
    const rows=parseRows(key,read('owned/'+q.generated),q.sqlSha256)
    return [key,{query:q.queryId,version:q.registryVersion??m.version,hash:q.sqlSha256,frozenThrough,rows}]
  }))
}

// These are code-level membership checks. They say nothing about volume or the effective date.
export function classify(record,tables){
  const {address,scope,chain,project}=record
  return Object.fromEntries(Object.entries(tables).map(([key,{rows}])=>{
    const hits=rows.filter(r=>r.address===address)
    const exact=hits.filter(r=>r.chain===chain)
    const sameProject=rows=>rows.some(r=>nameOf(r.project)===nameOf(project))
    let status
    if(scope==='test'||scope==='unmapped')status=scope
    else if(scope==='unspecified')status=hits.length?'network-review':'unlisted-unspecified'
    else if(!hits.length)status='unlisted'
    else if(exact.length)status=sameProject(exact)?'listed':'attribution-review'
    else if(key!=='x402Daily' && evm.test(address) && !hits.some(r=>nameOf(r.project)==='coinbase'))
      status='address-only-review'
    else status='chain-mismatch'
    return [key,{status,matches:hits.map(r=>r.project+'/'+r.chain)}]
  }))
}
