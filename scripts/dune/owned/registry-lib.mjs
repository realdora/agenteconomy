export function extendRegistry(body, id, additions) {
  if (!['6054244', '6057445'].includes(id)) return body
  const columns = id === '6054244' ? 'address, project, blockchain' : 'address, facilitator, chain'
  const rows = additions.map(r => {
    if (!/^0x[a-f0-9]{40}$/.test(r.address) || r.facilitator !== 'Coinbase' || r.chain !== 'base') throw Error('Unreviewed registry extension')
    if (body.toLowerCase().includes(r.address)) throw Error(`Address already present: ${r.address}`)
    return `(${r.address}, 'Coinbase', 'base')`
  })
  if (new Set(additions.map(r => r.address)).size !== additions.length) throw Error('Duplicate registry extension')
  return `SELECT ${columns} FROM (${body}) legacy\nUNION ALL\nSELECT ${columns} FROM (VALUES\n${rows.join(',\n')}\n) added(${columns})`
}

// Parse the pinned daily VALUES lists and the single Solana SELECT addition.
export function dailyMembership(sql) {
  const pattern = /(?:\(|SELECT)\s*'?(0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})'?\s*,\s*'([^']+)',\s*'(\w+)'(, true)?\s*(?=\))/g
  return [...sql.matchAll(pattern)].map(([,a,project,chain,added])=>({
    address:a.startsWith('0x') ? a.toLowerCase() : a, project, chain, added:!!added
  }))
}
