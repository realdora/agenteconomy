// Both the build and the mail monitor must reject inconsistent snapshots.
export function catalogErrors(cat) {
  const counts=xs=>xs.every(n=>Number.isSafeInteger(n) && n>=0)
  const errors=[]
  if(!cat || !counts([cat.uniqueProviders,cat.totalListings]) || !cat.uniqueProviders)
    return ['Missing Bazaar counts']
  if(cat.uniqueProviders>cat.totalListings) errors.push('Bazaar totals inconsistent')
  if(cat.reportedTotal!==undefined || cat.unreturnedListings!==undefined) {
    const duplicates=cat.duplicateListings??0, returned=cat.returnedListings??cat.totalListings
    const scan=cat.walk, second=scan?.confirmation
    const confirmedGap=duplicates===0 && cat.unreturnedListings>0 &&
      cat.unreturnedListings<=Math.min(50,Math.floor(cat.reportedTotal/1000)) &&
      scan?.limit===970 && second?.limit===990 && second.pages===Math.ceil(cat.reportedTotal/990) &&
      scan.tailRechecked===true && scan.emptyNext===true && second.returned===returned &&
      second.total===cat.reportedTotal && second.sha256===scan.sha256 && scan.distinctUrls===returned
    if(!counts([cat.reportedTotal,cat.totalListings,cat.uniqueProviders,cat.unreturnedListings,duplicates,returned]) ||
        !cat.uniqueProviders || (duplicates+cat.unreturnedListings>1 && !confirmedGap) ||
        (duplicates && !(Number.isSafeInteger(cat.duplicateOffset) && cat.duplicateOffset>0 &&
          cat.duplicateOffset<returned && cat.duplicateOffset%1000===0)) ||
        cat.reportedTotal!==returned+cat.unreturnedListings || returned!==cat.totalListings+duplicates)
      errors.push('Invalid Bazaar page reconciliation')
  }
  if(cat.walk!=null){
    const c=cat.walk
    if(!counts([c.limit,c.pages,c.total,c.distinctUrls]) || c.limit<20 || c.limit>1000 || c.limit%10 ||
       c.total!==cat.reportedTotal || c.total>200000 || c.pages!==Math.ceil(c.total/c.limit) ||
       c.distinctUrls<cat.uniqueProviders || c.distinctUrls>cat.totalListings ||
       c.headRechecked!==true || !/^[0-9a-f]{64}$/.test(c.sha256) ||
       (cat.duplicateListings && (c.limit!==1000 || ![90,110,130,170,190].includes(c.crossWidth) || !(cat.duplicateOffset%c.crossWidth))))
      errors.push('Bazaar catalog evidence inconsistent')
  }
  return errors
}

// One basis point (at least two listings) affects notification urgency only.
export const referenceMargin=total=>Math.max(2,Math.floor(total/10000))

// A declared total belongs to the scan that observed it. Older feeds only
// recorded the declaration alongside a successfully verified catalog.
export function reportedCatalog(web) {
  const cat=web.x402Services, check=web.x402CatalogCheck
  const report=check?.reported
  const valid=n=>Number.isSafeInteger(n) && n>0 && n<=200000
  const stale=Array.isArray(web.staleSections) && web.staleSections.includes('x402Services')
  const dated=v=>typeof v==='string' && /^\d{4}-\d\d-\d\d(?:T.*Z)?$/.test(v) && Number.isFinite(Date.parse(v))
  if(report===undefined) {
    if(!stale && !check?.failedScans && valid(cat?.reportedTotal) && dated(cat.asOf))
      return {total:cat.reportedTotal,asOf:cat.asOf}
    return
  }
  if(!valid(report?.total) || !dated(report.asOf) || !dated(check?.checkedAt) ||
     Date.parse(report.asOf)>Date.parse(check.checkedAt) ||
     (cat && (!dated(cat.asOf) || Date.parse(report.asOf)<Date.parse(cat.asOf))) ||
     (!stale && cat && report.total!==cat.reportedTotal))return
  return {total:report.total,asOf:report.asOf}
}
