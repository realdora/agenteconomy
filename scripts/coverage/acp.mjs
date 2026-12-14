import {addDays, mergeByDay} from './lib.mjs'

const fields = ['created','funded','submitted','completed','rejected']
const validDay = day => /^\d{4}-\d\d-\d\d$/.test(day) && Number.isFinite(Date.parse(day)) && addDays(day,0)===day
// Git ae3a8a9, successful Nov 28–30 window. Only Nov 30 returned events.
// A subsequent scan of either day replaces its archived evidence.
const archived = ['2026-11-28','2026-11-29'].map(day=>({day,executionId:'01M8SHTWDF27CG3724XEJB9E2H'}))

export function completeResults(payload, id) {
  const result = payload?.result
  if (!id || payload?.execution_id!==id || payload.state!=='QUERY_STATE_COMPLETED' || payload.is_partial || payload.error ||
      payload.next_offset!=null || payload.next_uri || !Array.isArray(result?.rows) ||
      result.metadata?.total_row_count!==result.rows.length)
    throw Error('Incomplete coverage result for '+id)
  return result.rows
}

function aggregate(rows,start,end) {
  const seen=new Set(), days=new Map()
  for (const r of rows) {
    const key=r.day+'/'+r.chain
    if (!validDay(r.day) || r.day<start || r.day>end || seen.has(key) ||
        !['base','robinhood','arc'].includes(r.chain) ||
        !fields.every(k=>Number.isSafeInteger(r[k]) && r[k]>=0))
      throw Error('Invalid ACP chain-day '+key)
    seen.add(key)
    const total=days.get(r.day) || {day:r.day}
    for (const k of fields) total[k]=(total[k]??0)+r[k]
    if (!fields.every(k=>Number.isSafeInteger(total[k]))) throw Error('Invalid ACP total')
    days.set(r.day,total)
  }
  return days
}

export function mergeAcp(stored,rows,window,executionId) {
  const {start,end}=window
  if (!executionId || !validDay(start) || !validDay(end) || start>end) throw Error('Invalid ACP window')
  const observed=aggregate(rows,start,end), empty=[]
  for(let day=start; day<=end; day=addDays(day,1))
    if(!observed.has(day)) empty.push({day,executionId})
  const emptyDays=mergeByDay(stored?.emptyDays??archived,empty,window).filter(r=>r.day>=addDays(end,-89))
  return {daily:mergeByDay(stored?.daily,rows,window),emptyDays}
}

export function acpWindow(a,run) {
  if(!validDay(a?.asOf)) return null
  const to=a.asOf, from=addDays(to,-6), start=addDays(to,-27)
  if(!run?.executionId || !validDay(run.window?.start) || run.window.start>to ||
     run.window.end!==to || !run.ok || !Array.isArray(a.daily)) return null
  let days
  try { days=aggregate(a.daily.filter(r=>r.day>=start),start,to) } catch { return null }
  const empty=a.emptyDays??archived
  if(!Array.isArray(empty)) return null
  for (const r of empty) {
    if(!validDay(r?.day)) return null
    if(r.day<start || r.day>to) continue
    if(!r.executionId || days.has(r.day) ||
      (r.day>=run.window.start && r.executionId!==run.executionId)) return null
    days.set(r.day,{day:r.day,...Object.fromEntries(fields.map(k=>[k,0]))})
  }
  const daily=[...days.values()].sort((a,b)=>a.day.localeCompare(b.day))
  const week=daily.filter(r=>r.day>=from)
  if(week.length!==7) return null
  const totals=Object.fromEntries(fields.map(k=>[k,week.reduce((n,r)=>n+r[k],0)]))
  return Object.values(totals).every(Number.isSafeInteger) ? {from,to,...totals,daily} : null
}
