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
export async function collectVirtuals(prev = {}, { get, getJobs, sleep = wait, clock = Date.now, warn = () => {} }) {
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
    const remaining = Date.parse(prev.directoryRetryAt) - clock()
    if (remaining > 0 && remaining <= 86400000) {
      out.directoryRetryAt = prev.directoryRetryAt
      throw Error('ACP directory DNS unavailable, next check at '+out.directoryRetryAt)
    }
    const n = total(await get(acp+'?pagination%5BpageSize%5D=1'))
    if (!positive(n) || n > 200000) throw Error('Implausible ACP registration count')
    out.acpRegisteredAgents = n
    out.acpAsOf = iso(clock)
    canWalk = true
  } catch (error) {
    if (error.cause?.code === 'ENOTFOUND') out.directoryRetryAt = new Date(clock()+86400000).toISOString()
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
  // Independent platform counter. It cannot replace directory totals, agent
  // registrations or the count of EVM completion events.
  if (getJobs) {
    const source = 'https://api.acp.virtuals.io/metrics?metricType=JOB&granularity=1d'
    const through = new Date(clock()-86400000).toISOString().slice(0,10)
    if (prev.platformJobs?.source === source) out.platformJobs = prev.platformJobs
    if (out.platformJobs?.through !== through) {
      try {
        const daily = jobIncrements((await getJobs(source))?.data?.datapoints, through)
        out.platformJobs = {source, through, asOf:iso(clock), daily,
          last7:daily.slice(-7).reduce((sum,r)=>sum+r.increment,0),
          note:'Virtuals JOB counter changes. Separate from on-chain completed jobs.'}
      } catch (error) {
        out.platformJobsUnavailable = true
        warn('platformJobs',error.cause?.code || error.message)
      }
    }
  }
  out.staleParts = stale
  // Legacy consumers used this field for both headline counts.
  out.asOf = [out.launchedAsOf, out.acpAsOf].filter(Boolean).sort()[0] || null
  return out
}

export function jobIncrements(points, through) {
  if (!Array.isArray(points)) throw Error('Missing Virtuals JOB series')
  const end = Date.parse(through+'T00:00:00.000Z')
  const daily = []
  let last
  for (const {timestamp,value} of points) {
    const at = Date.parse(timestamp)
    if (!Number.isFinite(at) || at % 86400000 || timestamp !== new Date(at).toISOString() ||
        at > end+86400000 || (last && at !== last.at+86400000))
      throw Error('Invalid Virtuals JOB dates')
    if (at > end) { last = {at}; continue }
    if (!Number.isSafeInteger(value) || value < 0 || (last && value < last.value))
      throw Error('Invalid Virtuals JOB counter')
    if (last) daily.push({day:timestamp.slice(0,10), increment:value-last.value})
    last = {at,value}
  }
  if (daily.length < 7 || daily.at(-1).day !== through) throw Error('Incomplete Virtuals JOB window')
  return daily.slice(-28)
}
