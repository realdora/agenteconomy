// One metric can be stale while another on the same page is fully verified.
// Use the observation time of this metric, never the build time of the page.
export function metricNote(row,web) {
  if (!row || row.publication==='historical') return
  const {id,publication,asOf}=row
  const directory=id==='virtualsRegistrations'||id==='virtualsAggregates'
  const v=web.virtuals||{}
  const issue=directory?v.directoryProblem:id==='virtuals'?v.launchProblem:null
  const prior=publication==='previous snapshot'
  const date=Number.isFinite(Date.parse(asOf))?asOf.slice(0,10):null
  const source=directory?'The Virtuals ACP directory':row.source
  if(publication==='withheld')
    return {label:'Under review',body:'We could not verify the full set of records. This figure is hidden until the source checks pass.'}
  if(issue==='invalid')
    return {label:'Under review',date,body:source+' returned an unexpected result. We excluded it.'}
  if(directory && prior && (issue==='paused'||v.directoryRetryAt))
    return {label:'Paused',date,body:source+' is unavailable. The on-chain count of completed jobs is tracked separately.'}
  if(prior || row.freshness==='review')
    return {label:'Delayed',date,body:'The latest update from '+source+' could not be verified.'}
  if(id==='x402Services' && web.x402Services?.unreturnedListings>0)
    return {label:'Partial',date,body:'The directory did not return every listing. Only the provider domains we could verify are included.'}
}

export function registryNote(quality) {
  const h=quality.registryHistory
  if(quality.registryChangeBlocked)
    return {label:'Under review',body:'We could not verify both weeks against the source records. The seven-day change is hidden. Registration totals still come from the registry.'}
  if(h?.mismatches?.length) {
    const n=h.mismatches.length
    return {label:'History note',body:'Registration totals and source records differ on '+n+' of '+h.comparedDays+
      ' days checked through '+h.through+'. The last two weeks agree. We use the registry total and count each event once.'}
  }
}

export const gaps={label:'Data gap',body:'Some observations are missing in this range. Gaps are left blank. A zero means the source reported no activity.'}
