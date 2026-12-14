// UTC dates refer to the upstream bulk scan, never the download.
const day = 86400000
export const shift = (date, n) => new Date(Date.parse(date) + n * day).toISOString().slice(0, 10)
export const monday = now => shift(new Date(now).toISOString().slice(0, 10), -((new Date(now).getUTCDay()+6)%7))
export const validWeek = date => /^\d{4}-\d\d-\d\d$/.test(date) &&
  Number.isFinite(Date.parse(date)) && monday(date) === date
export function checkWeek(row, now) {
  const {date, scanned, attempted, counts} = row ?? {}
  if (!validWeek(date) || date > monday(now) || date < '2026-07-06') throw Error('Invalid Radar week')
  if (!Number.isSafeInteger(scanned) || !Number.isSafeInteger(attempted) ||
      scanned <= 0 || attempted < scanned) throw Error('Invalid Radar sample')
  if (!counts || Object.keys(counts).length < 5 ||
      ['ucp', 'acp', 'ap2'].some(key => !Object.hasOwn(counts,key)) ||
      Object.entries(counts).some(([k,v])=> !/^[a-zA-Z0-9_]{1,60}$/.test(k) ||
        !Number.isSafeInteger(v) || v < 0 || v > scanned)) throw Error('Invalid Radar domain counts')
}
export function holes(weeks) {
  const dates = new Set(weeks.map(w=>w.date))
  const missing = []
  for (let d='2026-07-06'; d < weeks.at(-1)?.date; d=shift(d,7)) {
    if (!dates.has(d)) missing.push(d)
  }
  return missing
}
export function sameScan(a,b) {
  return a.date===b.date && a.attempted===b.attempted && a.scanned===b.scanned &&
    Object.keys(a.counts).length===Object.keys(b.counts).length &&
    Object.entries(a.counts).every(([k,v])=>b.counts[k]===v)
}
export function snapshot(section) {
  const {rows,meta} = section
  const counts = Object.fromEntries(rows.map(({check,value})=>[check,value]))
  if (Object.keys(counts).length !== rows.length) throw Error('Duplicate Radar check')
  return {date:meta.date, scanned:meta.successfulDomains, attempted:meta.totalDomains, counts}
}
export function checkArchive(weeks, now) {
  if (!Array.isArray(weeks) || !weeks.length) throw Error('Missing Radar archive')
  for (const [i,row] of weeks.entries()) {
    checkWeek(row,now)
    if (i && row.date<=weeks[i-1].date) throw Error('Unordered or duplicate Radar week')
  }
}
export function radarIssues(s,now) {
  const issues=[]
  if (!validWeek(s?.meta?.date) || s.meta.date>monday(now) ||
    s.meta.date < shift(new Date(now).toISOString().slice(0,10),-10)) issues.push('scan')
  try {
    checkArchive(s.weekly,now)
    if (!sameScan(s.weekly.at(-1),snapshot(s))) issues.push('latest')
    if (holes(s.weekly).length) issues.push('gap')
    if (s.prevMonth && s.prevMonth.date!==shift(s.meta.date,-28)) issues.push('comparison')
    if (s.pendingRevision) issues.push('revision')
  } catch { issues.push('archive') }
  return issues
}
