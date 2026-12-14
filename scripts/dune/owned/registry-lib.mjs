// Reviewed (facilitator, chain) pairs an extension may add. Anything else is
// refused, so an extension cannot silently widen scope to a new facilitator.
const REVIEWED = new Set(['Coinbase/base', 'Celo/celo'])
const EXTENSIBLE = ['6054244', '6057445']

// Each addition may name the registries it extends (`registries`); without it,
// it extends both, which keeps the 2026-10-22 Coinbase extension unchanged.
export function extendRegistry(body, id, additions) {
  if (!EXTENSIBLE.includes(id)) return body
  for (const {registries} of additions) {
    if (registries !== undefined && (!Array.isArray(registries) || !registries.length ||
        registries.some(r => !EXTENSIBLE.includes(r)) || new Set(registries).size !== registries.length))
      throw Error('Invalid registry scope')
  }
  const scoped = additions.filter(r => (r.registries || EXTENSIBLE).includes(id))
  if (!scoped.length) return body
  const columns = id === '6054244' ? 'address, project, blockchain' : 'address, facilitator, chain'
  const rows = scoped.map(r => {
    if (typeof r.facilitator !== 'string' || typeof r.chain !== 'string' || typeof r.address !== 'string' || !/^0x[a-f0-9]{40}$/.test(r.address) || !REVIEWED.has(`${r.facilitator}/${r.chain}`)) throw Error('Unreviewed registry extension')
    if (r.facilitator === 'Celo' && (r.registries?.length !== 1 || id !== '6054244'))
      throw Error('Celo is daily-only')
    if (body.toLowerCase().includes(r.address)) throw Error(`Address already present: ${r.address}`)
    return `(${r.address}, '${r.facilitator}', '${r.chain}')`
  })
  if (new Set(scoped.map(r => r.address)).size !== scoped.length) throw Error('Duplicate registry extension')
  return `SELECT ${columns} FROM (${body}) legacy\nUNION ALL\nSELECT ${columns} FROM (VALUES\n${rows.join(',\n')}\n) added(${columns})`
}

// Parse the pinned daily VALUES lists and the Solana SELECT additions.
export function dailyMembership(sql) {
  const pattern = /(?:\(|SELECT)\s*'?(0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})'?\s*,\s*'([^']+)',\s*'(\w+)'(, true)?\s*(?=\)|UNION ALL)/g
  const scopedCelo = sql.includes("project = 'Celo' AS added")
  return [...sql.matchAll(pattern)].map(([,a,project,chain,added])=>({
    address:a.startsWith('0x') ? a.toLowerCase() : a, project, chain, added:!!added || (scopedCelo && project==='Celo')
  }))
}
