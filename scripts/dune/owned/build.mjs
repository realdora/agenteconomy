import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { extendRegistry, dailyMembership } from './registry-lib.mjs'
import { questflowCandidate } from './questflow.mjs'
import { validateRegistry } from './scope-review.mjs'
const root = path.dirname(new URL(import.meta.url).pathname)
const file = path.join(root, 'manifest.json')
const manifest = JSON.parse(fs.readFileSync(file))
const normalize = sql => sql.replace(/--[^\n]*/g, '').trim().replace(/;+\s*$/, '')
const sha = value => crypto.createHash('sha256').update(value).digest('hex')
// Candidate-specific membership must not change receipts for the live query.
function extensionRows(file) {
  const extension = JSON.parse(fs.readFileSync(path.join(root, file)))
  return extension.addresses.map(a => extension.registries === undefined ? a : {...a, registries:extension.registries})
}
for (const [key, query] of Object.entries({...manifest.queries, dailyAlternative:manifest.dailyAlternative})) {
  const additions = [...manifest.extensions,...(query.extensions || [])].flatMap(extensionRows)
  const template = normalize(fs.readFileSync(path.join(root, query.template), 'utf8'))
  let sql = template
  for (const id of query.registries) {
    const registry = manifest.registries[id]
    const raw = fs.readFileSync(path.join(root, registry.file), 'utf8')
    if (sha(raw) !== registry.sha256) throw Error(`Registry ${id} changed: review and version it before rebuilding`)
    validateRegistry(raw,{frozen:true})
    const body = extendRegistry(normalize(raw), id, additions)
    if (/\bquery_\d+\b/.test(body)) throw Error(`Nested query dependency: ${id}`)
    sql = sql.replace(new RegExp(`\\bquery_${id}\\b`, 'g'), `(${body})`)
  }
  if (/\bquery_\d+\b/.test(sql)) throw Error(`Unresolved external query: ${key}`)
  // Reverse substitution proves that no filter, grouping or time bound changed.
  let reversed = sql
  for (const id of query.registries) reversed = reversed.replaceAll(`(${extendRegistry(normalize(fs.readFileSync(path.join(root, manifest.registries[id].file), 'utf8')), id, additions)})`, `query_${id}`)
  if (reversed !== template) throw Error(`Unexpected semantic edit: ${key}`)
  const attribution = query.registries.length ? `Based on source ${query.sourceQueryId} v${query.sourceVersion} by ${query.sourceOwner}; reviewed additions in manifest.` : `Preserves source ${query.sourceQueryId} v${query.sourceVersion} by ${query.sourceOwner}.`
  const revised = query.template === 'templates/x402DailyV3.sql'
  if (revised) {
    const legacy = fs.readFileSync(path.join(root, 'generated/x402Daily.sql'), 'utf8')
    const repair = JSON.parse(fs.readFileSync(path.join(root,'repairs/2026-12-12.json')))
    const rpc = JSON.parse(fs.readFileSync(path.join(root,'repairs/2026-12-12-base.json')))
    if (rpc.extendsVersion !== repair.registryVersion || rpc.registryVersion !== '2026-12-12-daily-v3.1' ||
        query.registryVersion !== '2026-12-13-daily-v3.1-celo' ||
        !sql.includes(`'${query.registryVersion}' AS daily_version`) ||
        !sql.includes("project = 'Celo' AS added") ||
        !sql.includes("AND (xf.project <> 'Celo' OR et.block_time >= TIMESTAMP '2026-12-12')"))
      throw Error('Daily version mismatch')
    // An EVM sender can already be present on a different chain (Pieverse on BNB).
    const planned = [
      ...Object.entries(repair.addresses).map(([project,address])=>({project,address,chain:address.startsWith('0x')?'base':'solana'})),
      ...Object.entries(rpc.senders).map(([project,{address,chain}])=>({project,address,chain}))
    ]
    // PR #53 extends the registry instead of the literal VALUES additions.
    const prior = dailyMembership(legacy), current = dailyMembership(sql)
    const celo = current.filter(r=>r.project==='Celo')
    if (celo.length!==1 || celo[0].chain!=='celo' || celo[0].address!=='0x0d74d5cefd2e7f24e623330ebe3d8d4cb45ffb48')
      throw Error('Missing or unexpected Celo signer')
    planned.push({address:celo[0].address,project:'Celo',chain:'celo'})
    if (JSON.stringify(current.filter(r=>!r.added)) !== JSON.stringify(prior))
      throw Error('Legacy daily membership changed')
    if (current.filter(r=>r.added).length !== planned.length ||
        new Set(planned.map(r=>r.chain+':'+r.address)).size !== planned.length)
      throw Error('Unexpected or duplicate daily additions')
    for (const {address,project,chain} of planned) {
      const match = r => r.address===address && r.chain===chain
      const found = current.filter(match)
      if (prior.some(match) || found.length!==1 || !found[0].added || found[0].project!==project)
        throw Error('Invalid daily addition: ' + chain + ':' + address)
    }
    sql = sql.split('\n').map(line => line.trimEnd()).filter(Boolean).join('\n')
  }
  const output = `-- Agent Economy owned ${revised ? 'daily revision' : 'production'} SQL; registry version ${query.registryVersion || manifest.version}.\n-- ${attribution}\n${sql}\n`
  if (process.argv.includes('--check') && query.sqlSha256 !== sha(output)) throw Error('Manifest SQL hash differs: ' + key)
  query.sqlSha256 = sha(output)
  if (process.argv.includes('--check')) {
    if (fs.readFileSync(path.join(root, query.generated), 'utf8') !== output) throw Error(`Generated SQL differs: ${key}`)
  } else fs.writeFileSync(path.join(root, query.generated), output)
}
// Keep unactivated repairs outside the query manifest consumed by the collector.
const active = key => fs.readFileSync(path.join(root, manifest.queries[key].generated), 'utf8')
const repair = questflowCandidate(active('x402Daily'), active('x402Cumulative'))
const candidateFile = path.join(root, 'candidates/x402DailyQuestflow.sql')
if (process.argv.includes('--check')) {
  if (fs.readFileSync(candidateFile, 'utf8') !== repair) throw Error('Questflow candidate differs')
} else {
  fs.mkdirSync(path.dirname(candidateFile), {recursive:true})
  fs.writeFileSync(candidateFile, repair)
  fs.writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n')
}
console.log('Owned queries verified; frozen source registries plus reviewed extensions; no executable external query references')
