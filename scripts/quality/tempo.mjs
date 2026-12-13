import {addDays} from '../coverage/lib.mjs'
import audit from '../../ops/audit/verification-20261212/tempo-zero-days.json' with {type:'json'}

export const contract=audit.contract
export const utc=seconds=>new Date(seconds*1000).toISOString().slice(0,10)

// A successful scan covers contiguous, inclusive RPC ranges, even when a
// particular range contains no matching logs. Never publish a partial pass.
export function tempoScan(first,head,chain,headTs,now,types) {
  if (chain!==4217 || head<=first || !Number.isSafeInteger(headTs) ||
      headTs>now+60 || now-headTs>900) throw Error('Invalid or stale Tempo head')
  let next=first
  const seen=new Set()
  const from=addDays(utc(headTs),-35), through=addDays(utc(headTs),-1)
  return {
    from,
    accept(start,end,logs) {
      if(start!==next || end<start || end>head || !Array.isArray(logs)) throw Error('Invalid Tempo range')
      for(const log of logs) {
        const key=log.blockNumber+'/'+log.logIndex
        if(typeof log.blockNumber!=='bigint' || log.blockNumber<start || log.blockNumber>end ||
          !Number.isSafeInteger(log.logIndex) || log.logIndex<0 || log.removed || seen.has(key) ||
          log.address?.toLowerCase()!==contract || !types.includes(log.eventName) ||
          !log.args?.payer || !log.args?.payee) throw Error('Invalid Tempo log '+key)
        seen.add(key)
      }
      next=end+1n
    },
    finish(earliestTs) {
      if(next!==head+1n || !seen.size || utc(earliestTs)>=from) throw Error('Incomplete Tempo history')
      return {chain,contract,firstBlock:String(first),headBlock:String(head),headTs,from,through,logs:seen.size}
    }
  }
}

// Only older dates use interpolation. Around a recent UTC boundary, read
// the precise event block once. Anchors on the same UTC day already fix it.
export async function eventDay(block,[b0,t0],[b1,t1],from,readTs) {
  if(block===b0 || utc(t0)===utc(t1)) return utc(t0)
  if(block===b1) return utc(t1)
  if(utc(t1)<from) return utc(Math.round(t0+Number(block-b0)/Number(b1-b0)*(t1-t0)))
  const ts=await readTs(block)
  if(!Number.isSafeInteger(ts) || ts<t0 || ts>t1) throw Error('Tempo timestamp outside anchors')
  return utc(ts)
}

export function tempoDays(data,feed,today,issues) {
  const cutoff=feed?.updatedAt?.slice(0,10)
  if(!Number.isFinite(Date.parse(cutoff))) throw Error('Missing Tempo observation date')
  const rows=data.daily.filter(r=>r.day<today && r.day<cutoff && r.events>0)
  const map=new Map(rows.map(r=>[r.day,r]))
  const zeros=new Set(Object.keys(audit.zeroDayManifests))
  const c=feed?.coverage
  let limit=cutoff
  if(c) {
    const ok=c.chain===4217 && c.contract===contract && c.firstBlock==='9764000' &&
      Number.isSafeInteger(+c.headBlock) && +c.headBlock>+c.firstBlock &&
      Number.isSafeInteger(c.headTs) && c.headTs>0 && c.headTs<=Date.parse(feed.updatedAt)/1000+60 &&
      c.from===addDays(utc(c.headTs),-35) && c.through===addDays(utc(c.headTs),-1) &&
      c.logs>0 && c.logs===data.totalEvents && feed.totalEvents===c.logs && Array.isArray(feed.daily) &&
      feed.daily.every((r,i)=>Number.isSafeInteger(r.events) && r.events>0 && r.day<=utc(c.headTs) &&
        (!i || feed.daily[i-1].day<r.day)) &&
      feed.daily.reduce((sum,r)=>sum+r.events,0)===c.logs &&
      JSON.stringify(feed.daily.slice(-90))===JSON.stringify(data.daily) &&
      (!data.coverage || JSON.stringify(data.coverage)===JSON.stringify(c))
    if(!ok) issues.push('Tempo scan and published snapshot disagree')
    else {
      for(let day=c.from;day<=c.through;day=addDays(day,1)) zeros.add(day)
      // A scan that crossed midnight cannot close its own head day.
      limit=utc(c.headTs)
      for(const day of map.keys()) if(day>=limit) map.delete(day)
    }
  }
  for(const day of zeros) if(day<limit && day<today && !map.has(day))
    map.set(day,{day,events:0,payers:0,payees:0})
  return [...map.values()].sort((a,b)=>a.day.localeCompare(b.day))
}
