import {addDays} from '../coverage/lib.mjs'

import {contract,reserve,emitters,version,utc,dualCoverage,firstDay} from './tempo-contracts.mjs'
export {contract,utc}

// A successful scan covers contiguous, inclusive RPC ranges, even when a
// particular range contains no matching logs. Never publish a partial pass.
export function tempoScan(first,head,chain,headTs,now,types) {
  if (chain!==4217 || head<=first || !Number.isSafeInteger(headTs) ||
      headTs>now+60 || now-headTs>900) throw Error('Invalid or stale Tempo head')
  let next=first
  const seen=new Set()
  const counts={[contract]:0,[reserve]:0}
  const from=firstDay, through=addDays(utc(headTs),-1)
  return {
    from,
    accept(start,end,logs) {
      if(start!==next || end<start || end>head || !Array.isArray(logs)) throw Error('Invalid Tempo range')
      for(const log of logs) {
        const key=log.blockNumber+'/'+log.logIndex
        if(typeof log.blockNumber!=='bigint' || log.blockNumber<start || log.blockNumber>end ||
          !Number.isSafeInteger(log.logIndex) || log.logIndex<0 || log.removed || seen.has(key) ||
          !emitters.includes(log.address) || !types.includes(log.eventName) ||
          !log.args?.payer || !log.args?.payee) throw Error('Invalid Tempo log '+key)
        seen.add(key)
        counts[log.address]++
      }
      next=end+1n
    },
    finish(earliestTs) {
      if(next!==head+1n || !counts[contract] || !counts[reserve] || utc(earliestTs)>from) throw Error('Incomplete Tempo history')
      return {chain,version,emitters:counts,firstBlock:String(first),headBlock:String(head),headTs,from,through,logs:seen.size}
    }
  }
}

// The feed contains every active day. The public summary retains its last 90
// active rows. Verify their common origin before filling any silent UTC day.
export function tempoDays(data,feed,today,issues) {
  if (!dualCoverage(feed)) {
    issues.push('Tempo dual coverage unavailable. Current activity withheld.')
    return []
  }
  const c=feed.coverage
  const types={}, map=new Map()
  let total=0, reserveTotal=0, last=''
  const invalid=()=>{
    issues.push('Tempo scan and published snapshot disagree')
    return []
  }
  if (!Array.isArray(feed.daily) || !Number.isFinite(Date.parse(feed.updatedAt)) ||
      c.headTs>Date.parse(feed.updatedAt)/1000+60 || data?.totalEvents!==c.logs ||
      JSON.stringify(data.coverage)!==JSON.stringify(c) ||
      JSON.stringify(data.daily)!==JSON.stringify(feed.daily.slice(-90)) ||
      JSON.stringify(data.byType)!==JSON.stringify(feed.byType) ||
      data.uniquePayers!==feed.uniquePayers || data.uniquePayees!==feed.uniquePayees) return invalid()
  for (const row of feed.daily) {
    if (!row) return invalid()
    const {day,events,reserveEvents,byType}=row
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day)) || addDays(day,0)!==day ||
        day<=last || day<addDays(c.from,-1) || day>utc(c.headTs) ||
        !Number.isSafeInteger(events) || events<=0 || !Number.isSafeInteger(reserveEvents) ||
        reserveEvents<0 || reserveEvents>events) return invalid()
    let n=0
    for (const [type,value] of Object.entries(byType||{})) {
      if (!['ChannelOpened','Settled','TopUp','CloseRequested','ChannelClosed','CloseRequestCancelled','ChannelExpired'].includes(type) ||
          !Number.isSafeInteger(value) || value<=0) return invalid()
      n+=value
      types[type]=(types[type]||0)+value
    }
    if (n!==events) return invalid()
    last=day
    total+=events
    reserveTotal+=reserveEvents
    map.set(day,row)
  }
  if (total!==c.logs || reserveTotal!==c.emitters[reserve] ||
      Object.keys(types).length!==Object.keys(feed.byType||{}).length ||
      Object.keys(types).some(k=>types[k]!==feed.byType[k])) return invalid()
  const rows=[]
  for(let day=c.from;day<=c.through && day<today;day=addDays(day,1))
    rows.push(map.get(day)??{day,events:0,reserveEvents:0,byType:{},payers:0,payees:0})
  const week=c.activeChannels7d
  if (week!=null && rows.length>=7 && rows.at(-1).day===c.through) {
    const n=rows.slice(-7).reduce((s,r)=>s+r.events,0)
    if (!Number.isSafeInteger(week) || week<0 || week>n || Boolean(week)!==Boolean(n)) return invalid()
  }
  return rows
}

// The independent Tempo job and the daily pipeline must publish the same slice.
// An unverified or older source must never replace a previously verified pair.
export function tempoSummary(feed,previous) {
  const {totalEvents,uniquePayers,uniquePayees,byType,coverage}=feed
  for (const n of [uniquePayers,uniquePayees])
    if (!Number.isSafeInteger(n) || n<1 || n>totalEvents) throw Error('Invalid Tempo address total')
  const summary={totalEvents,uniquePayers,uniquePayees,byType,daily:feed.daily.slice(-90),coverage}
  const issues=[]
  if (!tempoDays(summary,feed,feed.updatedAt.slice(0,10),issues).length || issues.length)
    throw Error('Invalid Tempo source: '+issues.join(', '))
  if (Number(previous?.coverage?.headBlock)>Number(coverage.headBlock) ||
      previous?.totalEvents>totalEvents || (dualCoverage(previous) &&
        emitters.some(a=>previous.coverage.emitters[a]>coverage.emitters[a])))
    throw Error('Tempo snapshot regressed')
  return summary
}
