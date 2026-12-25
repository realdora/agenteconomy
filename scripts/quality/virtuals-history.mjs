// Older clients still read the original fields. A retained directory total
// belongs to its own observation date, never to the fresh registration count.
export function usableTotals(a) {
  return typeof a?.asOf==='string' && Number.isFinite(Date.parse(a.asOf)) && a.agentsScanned>0 &&
    [a.agentsScanned,a.totalJobs,a.successfulJobs,a.grossAgenticUsd]
      .every(n=>Number.isSafeInteger(n) && n>=0) && a.successfulJobs<=a.totalJobs
}

export function historicalTotals(v) {
  return usableTotals(v?.aggregates) &&
    (v.aggregateStatus==='historical' || (Array.isArray(v.staleParts) && v.staleParts.includes('aggregates')))
}

// Only known missing fields on an otherwise available directory are expected.
// Malformed values, duplicate identities and failed live counts still alert.
export function expectedArchive(v) {
  return historicalTotals(v) && v.aggregateStatus==='historical' &&
    v.aggregateProblem==='missing-fields' && Array.isArray(v.staleParts) && v.staleParts.includes('aggregates') &&
    Number.isSafeInteger(v.acpRegisteredAgents) && v.acpRegisteredAgents>0 &&
    Number.isFinite(Date.parse(v.acpAsOf)) && Date.parse(v.acpAsOf)>=Date.parse(v.aggregates.asOf)
}
