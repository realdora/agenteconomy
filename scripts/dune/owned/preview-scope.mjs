// Usage: node scripts/dune/owned/preview-scope.mjs YYYY-MM-DD [last-closed-audit-day]
// Output goes to a new temporary directory only. Never patches or runs SQL.
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { validDay } from '../x402-contract.mjs'
import { candidateSql, usdcMint } from './scope-review.mjs'
import { questflowCandidate } from './questflow.mjs'
import { impactSql } from './scope-impact.mjs'

const read = f => readFileSync(new URL(f,import.meta.url),'utf8')
const hash = text => createHash('sha256').update(text).digest('hex')
const from = process.argv[2]
const data = JSON.parse(read('../../../public/data.json'))
const manifest = JSON.parse(read('manifest.json'))
const baseline = JSON.parse(read('../baselines.json'))
const affected = {x402Daily:'x402Daily', x402Cumulative:'x402', x402Chains:'x402Chains'}
const floor = [data.x402.daily.at(-1).day,data.x402.chainsAsOf.slice(0,10),
  // Cumulative SQL includes the UTC collection day.
  data.meta.queries.x402Cumulative.executedAt.slice(0,10)].sort().at(-1)
if (!validDay(from) || from <= floor || Object.values(affected).some(key=>from < baseline[key].cutoff))
  throw Error('A prospective boundary must follow all previously counted days')
// Validate the existing cumulative Polygon registration before staging changes.
questflowCandidate(read(manifest.queries.x402Daily.generated),read(manifest.queries.x402Cumulative.generated))
const through=process.argv[3]
const diagnostics=through ? impactSql(through,new Date().toISOString().slice(0,10),from) : {}
const dir = mkdtempSync(join(tmpdir(),'ae-scope-'))
const review = {
  from,active:false,
  questflow:{network:'polygon',change:'Other to Questflow from boundary only',cumulativeDelta:0},
  payaiSolana:{mint:usdcMint,signers:'legacy and mainnet',count:'distinct signatures',
    legs:'positive USDC between different token accounts',volume:'sum of priced eligible legs',
    missingBatches:'no inferred rows or backfill'},
  queries:{}
}
for (const name of Object.keys(affected)) {
  const q = manifest.queries[name]
  const current = read(q.generated)
  if (hash(current)!==q.sqlSha256) throw Error('Rebuild and verify '+name+' before review')
  const sql = candidateSql(name,current,from)
  writeFileSync(join(dir,name+'.sql'),sql)
  review.queries[name]={queryId:q.queryId, current:q.sqlSha256, candidate:hash(sql)}
}
if(through){
  review.diagnostics={through,executed:false,files:{}}
  for(const [name,sql] of Object.entries(diagnostics)){
    writeFileSync(join(dir,name+'.sql'),sql)
    review.diagnostics.files[name]=hash(sql)
  }
}
writeFileSync(join(dir,'review.json'),JSON.stringify(review,null,2)+'\n')
console.log(dir)
