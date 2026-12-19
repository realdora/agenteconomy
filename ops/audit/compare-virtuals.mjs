// Manual, read-only cross-check. Never imported by a collector or scheduled job.
import { readFile } from 'node:fs/promises'
import { acpWindow } from '../../scripts/coverage/acp.mjs'
import { addDays } from '../../scripts/coverage/lib.mjs'
import { validDay, validCount as count } from '../../scripts/dune/x402-contract.mjs'

const source = 'https://api.acp.virtuals.io/metrics?metricType=JOB&granularity=1d'

// The API reports a running counter. Compare adjacent UTC closes to the
// existing confirmed EVM series. Missing points and resets are not zeroes.
export function compareJobs(payload, extensions, today) {
  const snapshot = extensions?.acpV2
  const window = acpWindow(snapshot, extensions?.runs?.acpV2)
  if (!validDay(today) || !window || window.to >= today || window.daily.length !== 28)
    throw Error('Expected 28 verified complete days of ACP v2 data')
  const points = payload?.data?.datapoints
  if (!Array.isArray(points) || !points.length) throw Error('Missing JOB datapoints')
  const values = new Map()
  for (const {timestamp, value} of points) {
    const day = String(timestamp).slice(0,10)
    if (!validDay(day) || timestamp !== day+'T00:00:00.000Z' || day > today ||
        !count(value) || values.has(day)) throw Error('Invalid or duplicate JOB observation')
    if (day < today) values.set(day,value)
  }
  const differences = []
  let reported = 0, completed = 0
  for (const row of window.daily) {
    const day = row.day
    const delta = values.get(day) - values.get(addDays(day,-1))
    if (!count(delta)) throw Error('Missing JOB observation or counter reset at '+day)
    reported += delta
    completed += row.completed
    if (delta !== row.completed) differences.push({day,reported:delta,completed:row.completed})
  }
  if (!count(completed)) throw Error('Invalid completed total')
  return {source,from:window.daily[0].day,to:window.to,days:window.daily.length,
    reported,completed,differences}
}

if (import.meta.main) {
  const arg = process.argv[2]
  if (!arg) throw Error('Provide a saved JOB JSON file or --live')
  const snapshot = JSON.parse(await readFile(new URL('../../public/coverage-extensions.json',import.meta.url),'utf8'))
  let payload
  if (arg === '--live') {
    const r = await fetch(source,{redirect:'error',signal:AbortSignal.timeout(15000)})
    if (!r.ok) throw Error('Virtuals JOB HTTP '+r.status)
    payload = await r.json()
  } else payload = JSON.parse(await readFile(arg,'utf8'))
  const check = compareJobs(payload,snapshot,new Date().toISOString().slice(0,10))
  console.log(JSON.stringify(check,null,2))
  if (check.differences.length) process.exitCode = 1
}
