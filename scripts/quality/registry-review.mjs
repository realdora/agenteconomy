import {validCount,validDay} from '../dune/x402-contract.mjs'
import {explainHistory} from '../dune/registry-history.mjs'

// Read-only comparison before the rolling baseline begins. Published daily
// counts, Jan 25–Apr 5, from e73fec39278758de8a382e9e8687323f88c8a9c2.
// Never pass this reference to collection, folding or headline calculations.
const early=[
  1,0,0,6,13708,8118,1174,106,108,1547,3183,614,2477,639,13955,605,3329,400,
  548,765,3222,1740,5516,3883,310,381,621,8886,434,205,735,1962,1558,743,916,
  5458,5758,7734,6672,2903,2413,2601,2219,2357,2502,1669,2004,1990,1954,4186,
  3991,2407,2748,1783,1863,1755,1749,1402,3459,1603,1434,2485,3508,1078,1265,
  1096,1039,1021,938,613,739
]
const march=new Map([['2026-03-12',2005],['2026-03-25',1604],['2026-03-26',1436],
  ['2026-03-27',2487],['2026-03-30',1269]])
const dateAt=i=>new Date(Date.UTC(2026,0,25+i)).toISOString().slice(0,10)

// Always recheck the numbers, including a previously repaired Elysium day.
// A producer's 'reviewed' flag alone is insufficient to silence an incident.
export function registryReview(source,history=source?.reconcile?.history) {
  if(!history || !validDay(source?.asOf) || !validDay(history.from) || !validDay(history.through) ||
     history.through<history.from || history.through>source.asOf ||
     !Array.isArray(history.mismatches) || !Array.isArray(history.missing) ||
     !Array.isArray(source.daily) || history.missing.length ||
     history.comparedDays!==(Date.parse(history.through)-Date.parse(history.from))/86400000+1 ||
     history.matchedDays!==history.comparedDays-history.mismatches.length)
    throw Error('Incomplete ERC-8004 reconciliation')
  const rows=new Map()
  for(const row of source.daily){
    if(!validDay(row?.day)||!validCount(row.total)||rows.has(row.day))throw Error('Invalid ERC-8004 daily series')
    rows.set(row.day,row.total)
  }
  if((source.since==='2026-01-25' || rows.has('2026-01-25')) && history.from!=='2026-04-06')
    throw Error('ERC-8004 opening date changed')
  const overlap=source.daily.filter(r=>r.day>=history.from && r.day<=history.through)
  if(overlap.length!==history.comparedDays)throw Error('Missing ERC-8004 source day')
  const active=explainHistory(history)
  if(active.unresolved.length || active.sourceElysium.length ||
     new Set(history.mismatches.map(r=>r.day)).size!==history.mismatches.length ||
     history.mismatches.some(r=>r.day<history.from || r.day>history.through || rows.get(r.day)!==r.sources))
    throw Error('Unreviewed ERC-8004 difference')
  const differences=[]
  let comparedDays=history.comparedDays
  for(let i=0;history.from==='2026-04-06' && i<early.length;i++){
    const day=dateAt(i)
    if(day>=history.from)break
    // The directory has no rows for these two zero-count days.
    if((i===1 || i===2) && !rows.has(day))continue
    const published=early[i], sources=rows.get(day)
    if(sources!==published){
      if(!march.has(day) || march.get(day)!==sources)throw Error('ERC-8004 archive changed on '+day)
      differences.push({day,published,sources})
    }
    comparedDays++
  }
  for(const {day,published,sources} of history.mismatches)differences.push({day,published,sources})
  const extra=differences.reduce((sum,r)=>sum+r.sources-r.published,0)
  return {comparedDays,through:history.through,differences,extra}
}
