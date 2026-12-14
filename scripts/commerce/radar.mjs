import seed from './radar-seed.json' with {type:'json'}
import {checkArchive, checkWeek, holes, monday, sameScan, shift, snapshot} from './radar-state.mjs'

const endpoint = 'https://api.cloudflare.com/client/v4/radar/agent_readiness/summary/CHECK'
const rowsOf = counts => Object.entries(counts).map(([check,value])=>({check,value}))
const note = 'Weekly Cloudflare Radar domain counts. Dates are scan dates. Detection criteria and denominators differ by check. UCP can include partial implementations. Not payment counts.'

export function parseRadar(response,now) {
  const {meta,summary_0:raw} = response?.result ?? {}
  if (response?.success===false || !raw || Array.isArray(raw) ||
    (meta?.normalization && meta.normalization!=='RAW_VALUES')) throw Error('Invalid Radar response')
  const rows = Object.entries(raw).map(([check,n])=>{
    if (!['string','number'].includes(typeof n) || !/^\d+$/.test(String(n))) throw Error('Expected raw counts')
    return {check,value:Number(n)}
  })
  const item = snapshot({meta,rows})
  checkWeek(item,now)
  return {meta,rows,item}
}

// Bootstrap the historical archive once. Refuse to silently replace prior observations.
export async function collectRadar(previous, request, now=Date.now()) {
  const iso = new Date(now).toISOString(), today = iso.slice(0,10)
  const weeks = previous?.weekly ?? seed.filter(w=>w.date<=monday(now))
  if (previous?.weekly || weeks.length) checkArchive(weeks,now)
  const byDate = new Map(weeks.map(w=>[w.date,w]))
  let {rows,meta,asOf,pendingRevision,repair}=previous??{}
  if (previous) {
    const current=snapshot(previous)
    checkWeek(current,now)
    const archived=byDate.get(current.date)
    if (archived && !sameScan(archived,current)) throw Error('Radar latest differs from archive')
    if (weeks.at(-1)?.date>current.date) throw Error('Radar archive ahead of latest')
    if (!archived) byDate.set(current.date,{...current,retrieved:asOf.slice(0,10)})
  }
  const elapsed=now-Date.parse(asOf)
  // After Monday, try once per day until the returned scan week actually advances.
  if (!previous || !Number.isFinite(elapsed) || elapsed<0 ||
      (meta.date<monday(now) && elapsed>=20*36e5)) {
    const fresh=parseRadar(await request(endpoint),now)
    if (meta && fresh.meta.date<meta.date || weeks.at(-1)?.date>fresh.meta.date)
      throw Error('Radar scan week moved backwards')
    const old=byDate.get(fresh.item.date)
    if (old && !sameScan(old,fresh.item)) {
      if (!previous) throw Error('Historical Radar observation changed')
      pendingRevision={...fresh.item,retrieved:today}
    } else {
      rows=fresh.rows
      meta=fresh.meta
      if (!old) byDate.set(meta.date,{...fresh.item,retrieved:today})
    }
    asOf=iso
  }
  const ordered=()=>[...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date))
  const gaps=holes(ordered())
  // Round-robin, at most two historical calls per UTC day. Radar may return a
  // nearby scan even when a specific date was requested. Never relabel it.
  if (gaps.length && repair?.date!==today) {
    const start=gaps.findIndex(g=>g>repair?.last)
    const queue=start<1?gaps:gaps.slice(start).concat(gaps.slice(0,start))
    for (const wanted of queue.slice(0,2)) {
      repair={date:today,last:wanted}
      try {
        const {item}=parseRadar(await request(endpoint+'?date='+wanted),now)
        if (item.date===wanted) byDate.set(wanted,{...item,retrieved:today,source:'Radar CHECK?date='+wanted})
        else repair.received=item.date
      } catch { repair.failed=true }
    }
  }
  const weekly=ordered()
  const ref=byDate.get(shift(meta.date,-28))
  const prevMonth=ref ? {date:ref.date,rows:rowsOf(ref.counts)} : null
  return {asOf,meta,rows,weekly,prevMonth,note,
    ...(holes(weekly).length ? {repair}:{}),...(pendingRevision ? {pendingRevision}:{})}
}
