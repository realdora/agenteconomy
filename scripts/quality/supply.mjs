import { walkMcp } from './registry-walk.mjs'

const registry = 'https://registry.modelcontextprotocol.io/v0/servers'
const virtuals = 'https://api.virtuals.io/api/virtuals'
const acp = 'https://acpx.virtuals.io/api/agents'
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const iso = clock => new Date(clock()).toISOString()
const fresh = (at, clock) => clock() >= Date.parse(at) && clock() - Date.parse(at) < 20 * 3600000
const positive = value => Number.isSafeInteger(value) && value > 0

// The Smithery API has retired. Keep the last observed count for older
// clients, but never refresh its timestamp with an MCP registry observation.
export function historicalSmithery(prev = {}) {
  const at = prev.smitheryAsOf || prev.asOf
  if (!positive(prev.smitheryMcpServers) || !Number.isFinite(Date.parse(at))) return {}
  return { smitheryMcpServers: prev.smitheryMcpServers, smitheryAsOf: at, smitheryStatus: 'historical' }
}

export async function collectSupply(prev = {}, { get, sleep = wait, clock = Date.now }) {
  const history = historicalSmithery(prev)
  if (prev.walk?.exhausted && prev.walk.count === prev.officialMcpServers &&
      fresh(prev.asOf, clock) && positive(prev.officialMcpServers))
    return { ...prev, ...history, note: supplyNote }
  const startedAt = iso(clock)
  const walk = await walkMcp(async cursor => {
    if (cursor) await sleep(100)
    const url = new URL(registry)
    url.searchParams.set('limit', '100')
    url.searchParams.set('version', 'latest')
    if (cursor) url.searchParams.set('cursor', cursor)
    return get(url.toString())
  })
  if (walk.count < 1000) throw Error('MCP registry walk returned implausibly few servers')
  return {
    asOf: iso(clock), officialMcpServers: walk.count,
    walk: { ...walk, startedAt, method: 'sequential-cursor' }, ...history, note: supplyNote,
  }
}
const supplyNote = 'Official MCP Registry, latest version per unique name across all statuses. Smithery is a separate historical snapshot.'

function total(page) {
  const value = page?.meta?.pagination?.total
  if (!Number.isSafeInteger(value) || value < 0) throw Error('Invalid Virtuals pagination total')
  return value
}

async function launches(get, sleep) {
  let n = 0
  for (const chain of ['BASE', 'SOLANA', 'ETH']) {
    n += total(await get(virtuals+'?filters%5Bchain%5D='+chain+'&pagination%5BpageSize%5D=1'))
    await sleep(120)
  }
  if (!positive(n)) throw Error('Virtuals launch count unavailable')
  return n
}

async function aggregate(n, get, sleep, clock) {
  const fields = 'fields%5B0%5D=grossAgenticAmount&fields%5B1%5D=totalJobCount&fields%5B2%5D=successfulJobCount'
  let gross = 0, jobs = 0, successful = 0
  const seen = new Set()
  for (let page = 1; page <= Math.ceil(n / 100); page++) {
    const data = await get(acp+'?pagination%5BpageSize%5D=100&pagination%5Bpage%5D='+page+'&'+fields)
    if (total(data) !== n || data.meta.pagination.page !== page || !Array.isArray(data.data) ||
        data.data.length !== Math.min(100, n-seen.size)) throw Error('ACP page changed during enumeration')
    for (const row of data.data) {
      const id = row.id ?? row.documentId
      if (id == null || !String(id).trim() || seen.has(String(id))) throw Error('ACP listing identity missing or repeated')
      seen.add(String(id))
      const [usd, count, ok] = [row.grossAgenticAmount, row.totalJobCount, row.successfulJobCount].map(value =>
        typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN)
      if (!Number.isFinite(usd) || usd < 0 || !Number.isSafeInteger(count) || count < 0 ||
          !Number.isSafeInteger(ok) || ok < 0 || ok > count) throw Error('Invalid ACP agent totals')
      gross += usd
      jobs += count
      successful += ok
    }
    await sleep(120)
  }
  if (seen.size !== n) throw Error('Incomplete ACP agent walk')
  return { asOf: iso(clock), grossAgenticUsd: Math.round(gross), totalJobs: jobs,
    successfulJobs: successful, agentsScanned: seen.size, note: 'Sum of public ACP agent records. A job may appear on both sides.' }
}

// Launches, ACP registrations and the much slower aggregate walk can fail
// independently. Missing observations never become zero or acquire a new date.
export async function collectVirtuals(prev = {}, { get, sleep = wait, clock = Date.now, warn = () => {} }) {
  const out = {}, stale = []
  function failed(part, error) {
    stale.push(part)
    warn(part, error.cause?.code || error.message)
  }
  try {
    out.launchedAgents = await launches(get, sleep)
    out.launchedAsOf = iso(clock)
  } catch (error) {
    failed('launches', error)
    if (positive(prev.launchedAgents)) {
      out.launchedAgents = prev.launchedAgents
      out.launchedAsOf = prev.launchedAsOf || prev.asOf
    }
  }
  let canWalk = false
  try {
    const n = total(await get(acp+'?pagination%5BpageSize%5D=1'))
    if (!positive(n) || n > 200000) throw Error('Implausible ACP registration count')
    out.acpRegisteredAgents = n
    out.acpAsOf = iso(clock)
    canWalk = true
  } catch (error) {
    failed('registrations', error)
    if (positive(prev.acpRegisteredAgents)) {
      out.acpRegisteredAgents = prev.acpRegisteredAgents
      out.acpAsOf = prev.acpAsOf || prev.asOf
    }
  }
  if (prev.aggregates) out.aggregates = prev.aggregates
  if (!fresh(out.aggregates?.asOf, clock)) {
    if (canWalk) {
      try { out.aggregates = await aggregate(out.acpRegisteredAgents, get, sleep, clock) }
      catch (error) { failed('aggregates', error) }
    } else stale.push('aggregates')
  }
  out.staleParts = stale
  // Legacy consumers used this field for both headline counts.
  out.asOf = [out.launchedAsOf, out.acpAsOf].filter(Boolean).sort()[0] || null
  return out
}
