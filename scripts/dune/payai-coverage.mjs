// Reviewed membership, not automatic enrollment from a mutable /supported response.
// Keep the observed address separate from the signed-off query definitions.
export const mainnet = 'CjNFTjvBhbJJd2B5ePPMHRLx1ELZpa8dwQgGL727eKww'
export const legacy = '2wKupLR9q6wXYppw8Gr2NvWxKBUqm4PPJKkQfoxHDBg4'
const original = '2026-10-22-coinbase-base-v2'
export const payaiDaily = new Map([
  [original,[legacy]],['2026-12-13-daily-v3.1-celo',[legacy]],['2026-12-12-daily-v3.1',[legacy]]
])
const tracked = {
  x402Daily:[8748139,payaiDaily],
  x402Cumulative:[8748138,new Map([[original,[legacy]]])],
  x402Chains:[8734676,new Map([[original,[legacy]]])]
}

export function payaiCoverage(data) {
  const queries={}
  for (const [id,[queryId,versions]] of Object.entries(tracked)) {
    const run=data.meta?.queries?.[id]
    const matches=Array.isArray(data.sources)?data.sources.filter(s=>s?.queryId===queryId):[]
    const version=matches.length===1 ? matches[0].definitionVersion : undefined
    const registry=id==='x402Daily' ? data.x402.dailyCoverage?.registryVersion??data.x402.coverage?.registryVersion
      : data.x402.coverage?.registryVersion
    const signers=run?.queryId===queryId && version===registry ? versions.get(version) : null
    queries[id]={queryId:run?.queryId,version,signers:signers??null,
      status:!signers?'unverified':signers.includes(mainnet)?'included':'excluded'}
  }
  return {observedOn:'2026-12-28',reference:'https://facilitator.payai.network/supported',
    observedFeePayer:mainnet,queries}
}

// A coordinated migration may move all three definitions together. Never
// silently accept an unknown or partially applied set of query versions.
export function payaiScopeMismatch(data) {
  const snapshot=data?.x402?.payaiSolanaCoverage
  if (!snapshot && !data?.sources?.some?.(s=>s?.queryId===8748139)) return false // unversioned archive
  const actual=payaiCoverage(data)
  const statuses=new Set(Object.values(actual.queries).map(q=>q.status))
  return statuses.size!==1 || statuses.has('unverified') ||
    (snapshot!=null && JSON.stringify(snapshot)!==JSON.stringify(actual))
}
