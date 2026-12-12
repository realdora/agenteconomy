import {createHash} from 'node:crypto'

export function namesDigest(names) {
  return createHash('sha256').update(JSON.stringify([...names].sort())).digest('hex')
}

// latest is one listing per name. A moving or truncated view cannot certify a count.
export async function walkMcp(fetchPage, limit = 2000) {
  const cursors = new Set(), names = new Set()
  let cursor = null
  for (let page = 1; page <= limit; page++) {
    const data = await fetchPage(cursor)
    const rows = data?.servers, meta = data?.metadata
    if (!Array.isArray(rows) || !meta || !Number.isInteger(meta.count) || meta.count !== rows.length)
      throw Error('MCP invalid page metadata')
    for (const row of rows) {
      const name = row?.server?.name
      if (typeof name !== 'string' || !name.trim() || names.has(name)) throw Error('MCP duplicate or missing name')
      names.add(name)
    }
    cursor = meta.nextCursor
    if (cursor == null || cursor === '') return {count:names.size, pages:page, exhausted:true, sha256:namesDigest(names)}
    if (!rows.length || typeof cursor !== 'string' || cursors.has(cursor)) throw Error('MCP stalled cursor')
    cursors.add(cursor)
  }
  throw Error('MCP pagination limit reached with nextCursor')
}
