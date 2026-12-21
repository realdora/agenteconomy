// Compare identical complete UTC days. A row is evidence for one series only.
// Never infer zero, add a difference to the headline, or overwrite a frozen day.
import {validDay,validCount} from './x402-contract.mjs'
import {foldRegistryWindow} from './baseline-lib.mjs'

// Review of 1704fc5. Only these exact pairs are already disclosed. A change to
// either side must either reconcile exactly or become a new discrepancy.
const reviewed=new Map([
  ['2026-04-07',[5928,5931]], ['2026-05-05',[303,1032]], ['2026-07-04',[1203,6582]],
  ['2026-09-16',[2983,3010]], ['2026-11-28',[1649,1441]],
  ['2026-11-29',[1578,1365]], ['2026-11-30',[1605,1406]]
])
const shift=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10)
function indexed(rows,field) {
  const values=new Map()
  if(!Array.isArray(rows) || !rows.length)throw Error('Missing ERC-8004 '+field+' series')
  let last=''
  for(const row of rows){
    if(!validDay(row?.day) || row.day<=last || !validCount(row[field]))
      throw Error('Invalid or duplicate ERC-8004 '+field+' observation')
    values.set(row.day,row[field])
    last=row.day
  }
  return values
}

export function registryHistory(frozen,registry,source,today) {
  const cutoff=frozen?.cutoff?.slice(0,10)
  const stamp=Date.parse(registry?.asOf)
  if(!Number.isFinite(stamp) || (today!=null&&!validDay(today)))throw Error('Invalid ERC-8004 observation date')
  const observed=new Date(stamp).toISOString().slice(0,10)
  const end=today && today<observed ? today : observed
  if(!validDay(cutoff) || !validDay(end) || !validDay(source?.asOf) || cutoff>end)
    throw Error('Invalid ERC-8004 cutoff')
  const ledger=indexed(frozen.daily,'agents'), recent=indexed(registry.daily,'agents'), totals=indexed(source.daily,'total')
  const from=frozen.daily[0].day
  if(frozen.daily.at(-1).day>=cutoff || registry.daily.at(-1).day>observed || source.daily.at(-1).day>source.asOf)
    throw Error('ERC-8004 row outside declared range')
  for(const [date,value] of recent){
    if(date>=end)continue
    if(date<cutoff){
      if(ledger.get(date)!==value)throw Error('Frozen ERC-8004 day conflicts with feed on '+date)
    }else ledger.set(date,value)
  }
  const through=[shift(end,-1),source.asOf].sort()[0]
  if(from>through)throw Error('ERC-8004 histories do not overlap')
  const missing=[],mismatches=[]
  let comparedDays=0
  for(let day=from;day<=through;day=shift(day,1)){
    if(!ledger.has(day)||!totals.has(day)){
      missing.push({day,registry:!ledger.has(day),sources:!totals.has(day)})
      continue
    }
    comparedDays++
    const published=ledger.get(day), sources=totals.get(day), pair=reviewed.get(day)
    if(published!==sources)mismatches.push({day,published,sources,reviewed:pair?.[0]===published&&pair[1]===sources})
  }
  return {from,through,comparedDays,matchedDays:comparedDays-mismatches.length,missing,mismatches}
}

// The Dec 14 event replay verified opposite sides of these discrepancies.
// Compare exact pairs again before assigning a cause. Never net or book them.
export function explainHistory(history) {
  const result={frozenRegistry:[],sourceElysium:[],unresolved:[]}
  for (const {day,published,sources} of history.mismatches) {
    const pair=reviewed.get(day)
    if (!pair || pair[0]!==published || pair[1]!==sources) result.unresolved.push(day)
    else if (sources>published) result.frozenRegistry.push({day,shortfall:sources-published})
    else result.sourceElysium.push({day,shortfall:published-sources})
  }
  result.unresolved.push(...history.missing.map(r=>r.day))
  return result
}

// A 7D percentage compares two complete weeks. Old differences are disclosed
// but only a gap or conflict inside these 14 days invalidates this comparison.
export function blocksRegistryChange(history,latest) {
  if(!history || !validDay(latest) || history.through<latest) return true
  const from=shift(latest,-13)
  return history.from>from || [...history.missing,...history.mismatches].some(r=>r.day>=from && r.day<=latest)
}

export function requireReviewedHistory(history,previousDaily){
  // Keep old archives reproducible, but never silently accept the same
  // historical shortfall again once the source table has caught up.
  if(previousDaily){
    const reverted=history.mismatches.find(row=>row.sources<row.published &&
      previousDaily.some(r=>r.day===row.day && r.total===row.published))
    if(reverted)throw Error('ERC-8004 source regression on '+reverted.day)
  }
  const first=history.missing[0]??history.mismatches.find(row=>!row.reviewed)
  if(!history.comparedDays || first)throw Error('Unverified ERC-8004 history on '+(first?.day??'unknown day'))
}

// A delayed source refresh only postpones freezing this registry. It does not
// block collection or prevent other series from moving their own cutoffs.
export function checkRegistryFold(before,after,extension){
  const run=extension?.runs?.erc8004Sources, section=extension?.erc8004Sources
  if(!run?.ok || !validDay(section?.asOf) || run.window?.end!==section.asOf ||
    !validDay(before.cutoff) || !validDay(after.cutoff) || before.cutoff>=after.cutoff ||
    section.asOf<shift(after.cutoff,-1))throw Error('ERC-8004 sources do not cover the fold')
  const totals=indexed(section.daily,'total'), ledger=indexed(after.daily,'agents')
  const prior=indexed(before.daily,'agents')
  if(!validCount(before.totalAgents) || !validCount(after.totalAgents) ||
     before.daily.at(-1).day>=before.cutoff || after.daily.at(-1).day>=after.cutoff ||
     [...prior].some(([day,n])=>ledger.get(day)!==n) ||
     [...ledger.keys()].some(day=>day<before.cutoff&&!prior.has(day)))
    throw Error('ERC-8004 fold changed frozen history')
  let increment=0
  for(let day=before.cutoff;day<after.cutoff;day=shift(day,1)){
    if(!ledger.has(day)||ledger.get(day)!==totals.get(day))throw Error('ERC-8004 fold mismatch on '+day)
    increment+=ledger.get(day)
  }
  if(!validCount(increment)||after.totalAgents!==before.totalAgents+increment)
    throw Error('ERC-8004 fold total mismatch')
  // The host scan retains chain detail for its recent window. Equal day totals
  // alone cannot rule out a missing chain offset by an overcount on another.
  const rows=section.recentRows?.filter(r=>r.day>=before.cutoff && r.day<after.cutoff)
  if(!rows?.length || rows.some(r=>!validDay(r.day)||!r.chain||!validCount(r.registered)))
    throw Error('ERC-8004 fold needs chain-level observations')
  const expected=foldRegistryWindow(before,rows.map(r=>({
    block_date:r.day,blockchain:r.chain,registered:r.registered
  })),after.cutoff)
  const sorted=chains=>chains.map(c=>[c.name,c.agents]).sort(([a],[b])=>a.localeCompare(b))
  if(JSON.stringify(sorted(expected.chains))!==JSON.stringify(sorted(after.chains)) ||
     JSON.stringify(expected.daily)!==JSON.stringify(after.daily))
    throw Error('ERC-8004 fold chain or day breakdown mismatch')
}
