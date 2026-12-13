// Only the daily series changes. Never pass the cumulative/chain baselines here.
import { isDeepStrictEqual } from 'node:util'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { validCount, validDay } from './x402-contract.mjs'

const raw = readFileSync(new URL('./owned/repairs/2026-12-12.json', import.meta.url))
if (createHash('sha256').update(raw).digest('hex') !== '3def572d8b0185a10ea3583769c41aef239f970b999529aa0e2f00ad77a7653a')
  throw Error('Daily evidence changed. Reconcile against the fixed diagnostic before use.')
const diagnostic = JSON.parse(raw)
const {executionId,previousVersion} = diagnostic
const extra = readFileSync(new URL('./owned/repairs/2026-12-12-base.json', import.meta.url))
const rpcEvidenceSha256 = '7d91bf85c38a047970a9f7cf1d11ce523f5bb97ab50302b0dc45bad85f1a2254'
if (createHash('sha256').update(extra).digest('hex') !== rpcEvidenceSha256)
  throw Error('Base receipt evidence changed. Reconcile against the fixed RPC observations.')
const rpc = JSON.parse(extra)
export const dailyVersion = '2026-12-13-daily-v3.1-celo'
export const celoFrom = '2026-12-12' // First day beyond the fixed v3.1 evidence.
const diagnosticProjects = Object.keys(diagnostic.addresses)
const rpcProjects = Object.keys(rpc.senders)
const projects = [...diagnosticProjects,...rpcProjects,'Celo']
if (rpc.registryVersion !== '2026-12-12-daily-v3.1' || rpc.extendsVersion !== diagnostic.registryVersion || new Set(projects).size !== projects.length ||
    !isDeepStrictEqual(rpc.days,diagnostic.days.map(r=>r.day)) ||
    Object.values(rpc.senders).some(r=>r.chain !== 'base' || r.counts.length !== rpc.days.length || !r.counts.every(validCount)))
  throw Error('Incompatible daily evidence')
const days = diagnostic.days.map((row,i)=>{
  const out = {...row,Celo:0}
  for (const project of rpcProjects) {
    out[project] = rpc.senders[project].counts[i]
    out.delta += out[project]
    out.scenario += out[project]
  }
  return out
})
const provenance = {diagnosticProjects,rpcProjects,rpcEvidenceSha256,
  celo:{chain:'celo',address:'0x0d74d5cefd2e7f24e623330ebe3d8d4cb45ffb48',from:celoFrom}}
const start = days[0].day
const next = day => new Date(Date.parse(day) + 86400000).toISOString().slice(0,10)

if (celoFrom !== next(days.at(-1).day)) throw Error('Celo overlaps or skips a diagnostic date')

// Preflight before any API calls. Do not write until a matching result passes
// validation. Subsequent folds carry the revision marker forward unchanged.
export function prepareDaily(base, previous, active) {
  const prior = previous?.dailyCoverage
  if (base?.dailyCoverage || prior) {
    const cutoff = prior?.migrationCutoff
    if (!active || !validDay(base?.cutoff) || !validDay(cutoff) || cutoff > next(days.at(-1).day) ||
        cutoff > base.cutoff || prior.celoFrom !== celoFrom || prior.registryVersion !== dailyVersion || prior.expandedCoverageFrom !== start ||
        prior.diagnosticExecutionId !== executionId || !isDeepStrictEqual(prior.provenance,provenance) || !isDeepStrictEqual(prior.projects,projects) ||
        prior.frozenDelta !== days.filter(d => d.day < cutoff).reduce((sum,d) => sum + d.delta,0) ||
        !isDeepStrictEqual(base.dailyCoverage,prior))
      throw Error('Daily coverage mismatch. Restore a matching baseline and feed together.')
    for (const row of days) {
      if (row.day < base.cutoff && base.daily.find(r => r.day === row.day)?.txs !== row.scenario)
        throw Error('Revised frozen total differs on ' + row.day)
    }
    return base
  }
  if (!active) return base
  if (base?.coverage?.registryVersion !== previousVersion ||
      previous?.coverage?.registryVersion !== base.coverage.registryVersion ||
      !validDay(base.cutoff) || base.cutoff > next(days.at(-1).day))
    throw Error('Unsupported daily baseline or unverified days beyond diagnostic window')
  const out = structuredClone(base)
  const frozen = new Map(out.daily.map(r => [r.day,r]))
  if (frozen.size !== out.daily.length || out.daily.some(r => !validDay(r.day) || r.day >= out.cutoff || !validCount(r.txs)))
    throw Error('Invalid frozen daily series')
  let frozenDelta = 0
  for (const row of days) {
    if (row.day >= out.cutoff) continue
    const old = frozen.get(row.day)
    if (old?.txs !== row.published) throw Error('Unmatched frozen total for ' + row.day)
    old.txs += row.delta
    frozenDelta += row.delta
  }
  out.dailyCoverage = {
    registryVersion:dailyVersion, expandedCoverageFrom:start, celoFrom, projects,
    diagnosticExecutionId:executionId, provenance:structuredClone(provenance), migrationCutoff:out.cutoff, frozenDelta
  }
  out.source += ' + ' + dailyVersion + ' daily activity only from ' + start + ', Celo from ' + celoFrom
  return out
}

export function checkDailyRows(rows, base, executedAt) {
  if (!base?.dailyCoverage) {
    if (rows.some(r => 'daily_version' in r || 'added_txs' in r || r.project==='Celo')) throw Error('Unexpected versioned daily rows')
    return
  }
  if (!executedAt) throw Error('Missing daily execution time')
  const end = new Date(executedAt).toISOString().slice(0,10)
  const totals = new Map(), added = new Map()
  for (const r of rows) {
    const day = String(r.period).slice(0,10), key = day + '/' + r.project
    if (r.daily_version !== dailyVersion || !validDay(day) || day >= end ||
        typeof r.project !== 'string' || !r.project.trim() || added.has(key) ||
        !validCount(r.txs) || !validCount(r.added_txs) || r.added_txs > r.txs ||
        (r.project==='Celo' && (day<celoFrom || r.added_txs!==r.txs)) ||
        (r.added_txs && (day < start || !projects.includes(r.project))))
      throw Error('Invalid or mixed daily revision row ' + key)
    added.set(key,r.added_txs)
    totals.set(day,(totals.get(day) || 0) + r.txs)
  }
  for (let day = base.cutoff; day < end; day = next(day)) {
    if (!totals.has(day)) throw Error('Missing daily window date ' + day)
    const expected = days.find(r => r.day === day)
    if (expected && (totals.get(day) !== expected.scenario ||
        projects.some(p => (added.get(day + '/' + p) || 0) !== expected[p])))
      throw Error('Daily result differs from the verified window on ' + day)
  }
  if (end <= base.cutoff) throw Error('No current daily window')
}

export function checkDailyResult(result, limit, versioned, executionId, executedAt) {
  const rows = result.result.rows
  const status = result._executionStatus?.state || result.state
  const count = result.result?.metadata?.total_row_count
  if (result.is_partial || result.state === 'QUERY_STATE_COMPLETED_PARTIAL' ||
      (status && status !== 'QUERY_STATE_COMPLETED') || rows.length >= limit ||
      (count != null && count !== rows.length) || result.next_uri || result.next_offset ||
      (versioned && (!status || !executionId || !executedAt || count == null)))
    throw Error('Incomplete daily execution. Refusing to publish or fold.')
}
