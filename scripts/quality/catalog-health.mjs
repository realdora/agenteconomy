// Both the build and the mail monitor must reject inconsistent snapshots.
export function catalogErrors(cat) {
  const counts=xs=>xs.every(n=>Number.isSafeInteger(n) && n>=0)
  const errors=[]
  if(!cat || !counts([cat.uniqueProviders,cat.totalListings]) || !cat.uniqueProviders)
    return ['Missing Bazaar counts']
  const share=cat.top2ListingSharePct??cat.top2SharePct
  if(share!==undefined && (!Number.isFinite(share) || share<0 || share>100))errors.push('Invalid Bazaar share')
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

// daily-v1 reads the official total separately, even on a successful walk.
// Only legacy producers can infer a declaration from the walk itself.
export const independentCatalog=check=>check?.mode==='daily-v1'
export const validTotal=n=>Number.isSafeInteger(n) && n>0 && n<=200000
export const dated=v=>typeof v==='string' && /^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:\.\d+)?Z)?$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v.slice(0,10)
export const agedReference=web=>Date.parse(web.x402CatalogCheck?.checkedAt ?? web.updatedAt)-
  Date.parse(web.x402Services?.asOf)>=72*3600000
export function reportedCatalog(web) {
  const cat=web.x402Services, check=web.x402CatalogCheck
  const report=check?.reported
  const daily=independentCatalog(check)
  const stale=Array.isArray(web.staleSections) && web.staleSections.includes('x402Services')
  if(report===undefined) {
    if(!daily && !stale && !check?.failedScans && validTotal(cat?.reportedTotal) && dated(cat.asOf))
      return {total:cat.reportedTotal,asOf:cat.asOf}
    return
  }
  if(!validTotal(report?.total) || !dated(report.asOf) || !dated(check?.checkedAt) ||
     Date.parse(report.asOf)>Date.parse(check.checkedAt) ||
     (!daily && cat && (!dated(cat.asOf) || Date.parse(report.asOf)<Date.parse(cat.asOf))) ||
     (!daily && !stale && cat && report.total!==cat.reportedTotal))return
  return {total:report.total,asOf:report.asOf}
}

export function validCatalog(cat) {
  if(!cat?.walk || catalogErrors(cat).length)return false
  // An independent width must still carry its end-of-catalog evidence.
  const c=cat.walk
  return c.alternate===undefined || (c.limit===970 && c.alternate===990 &&
    c.guard===32 && c.tailRechecked===true && c.emptyNext===true &&
    c.distinctUrls===cat.totalListings && (!cat.unreturnedListings ||
      (c.confirmation?.limit===990 && c.confirmation.sha256===c.sha256 &&
        c.confirmation.total===cat.reportedTotal && c.confirmation.returned===cat.returnedListings &&
        c.confirmation.pages===Math.ceil(c.total/990))))
}
