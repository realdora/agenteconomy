// Offline only. Frozen registry exports and receipts must remain byte-identical
// to their saved Dune definitions until a coordinated activation.
import { dailyMembership } from './registry-lib.mjs'
import { validDay } from '../x402-contract.mjs'

const chains = new Set('abstract arbitrum avalanche_c base bnb celo hyperevm optimism peaq polygon sei solana'.split(' '))
import {quest,correctQuestflow} from './questflow.mjs'
export {quest}
export const mainnet = 'CjNFTjvBhbJJd2B5ePPMHRLx1ELZpa8dwQgGL727eKww'
export const legacy = '2wKupLR9q6wXYppw8Gr2NvWxKBUqm4PPJKkQfoxHDBg4'

function once(sql, before, after) {
  const parts = sql.split(before)
  if (parts.length !== 2) throw Error('Expected exactly one SQL scope anchor: '+before)
  return parts.join(after)
}

export function validateRegistry(sql, { frozen=false }={}) {
  const known = new Set()
  let duplicate402104 = false
  let rows = 0
  for (const raw of sql.split('\n')) {
    let line = raw.replace(/--.*/, '').trim()
    if (/^SELECT\s+'/.test(line)) line = '(' + line.slice(6).trim() + ')'
    if (!/^\(\s*(0x|')/.test(line)) continue
    // Daily and cumulative registries have opposite column orders.
    const fields = line.match(/^\(\s*([^,]+),\s*([^,]+),\s*'([^']+)'(?:, true)?\s*\),?$/)
    if (!fields) throw Error('Unparsed registry row: '+line)
    const [,a,b,chain] = fields
    const addressField = [a,b].find(v=>/^(?:0x[a-fA-F0-9]{40}|'[1-9A-HJ-NP-Za-km-z]{32,44}')$/.test(v.trim()))
    if (!addressField) throw Error('Invalid registry address')
    const value = addressField.trim().replaceAll("'",'')
    const address = value.startsWith('0x') ? value.toLowerCase() : value
    const pinned = frozen && chain==='polgyon' && address===quest && b.trim()==="'Questflow'"
    if (!pinned && (!chains.has(chain) || address.startsWith('0x') === (chain==='solana')))
      throw Error('Unknown or incompatible chain '+chain)
    const key = chain+'/'+address
    // Frozen 6057445 has one identical row twice. Its consumers use IN,
    // never a multiplicative join. Reject every other duplicate.
    if (known.has(key)) {
      if (!frozen || duplicate402104 || key !== 'base/0x73b2b8df52fbe7c40fe78db52e3dffdd5db5ad07' ||
          a.trim() !== "'402104'") throw Error('Duplicate registry key '+key)
      duplicate402104 = true
    }
    known.add(key)
    rows++
  }
  if (!rows) throw Error('No registry rows found')
  return rows
}

// A shared rule for both PayAI Solana signers. Prior to activation only
// the legacy signer is in scope, with its original filters and row counts.
// Do not use USD pricing as a proxy for the presence of a transfer.
export const usdcMint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
function transferScope(after, prefix='') {
  const payer = prefix+'tx_signer'
  return `(${payer} <> '${mainnet}' OR ${prefix}block_time >= ${after})
    AND (${payer} NOT IN ('${legacy}', '${mainnet}') OR ${prefix}block_time < ${after}
      OR (${prefix}token_mint_address = '${usdcMint}'
          AND ${prefix}amount > 0
          AND ${prefix}from_token_account <> ${prefix}to_token_account
          AND ${prefix}from_token_account <> '' AND ${prefix}to_token_account <> ''
          AND ${prefix}tx_id <> ''))`
}

// One transaction can carry several qualifying legs. Count its signature once
// in the daily series too. Leave every qualifying USD leg for the gross sum.
function dailySolanaCounts(after) {
  const eligible = `st.tx_signer IN ('${legacy}', '${mainnet}') AND st.block_time >= ${after}`
  return `count_if(NOT (${eligible}))
           + count(DISTINCT CASE WHEN ${eligible} THEN st.tx_id END) AS txs,
         count_if(xf.added AND NOT (${eligible}))
           + count(DISTINCT CASE WHEN xf.added AND ${eligible} THEN st.tx_id END) AS added_txs`
}

// Build the review copy separately. The earliest release boundary is after
// the last previously published day. No edits to baselines or old amounts.
export function candidateSql(name, sql, from, scope='combined') {
  if (!['combined','payai-only'].includes(scope)) throw Error('Unknown review scope')
  const includeQuest = scope==='combined'
  const version = from + (includeQuest ? '-daily-v3.2' : '-daily-v3.2-payai')
  if (!validDay(from) || from<'2026-12-13') throw Error('Invalid coverage boundary')
  if (sql.includes(mainnet)) throw Error('PayAI payer already registered')
  const after = `TIMESTAMP '${from}'`
  if (name==='x402Daily') {
    const before = dailyMembership(sql)
    // The pinned typo never matched Polygon. Drop only that inert row in a
    // PayAI-only preview. Keep the existing cumulative and chain filters.
    sql = correctQuestflow(sql)
    if (!includeQuest) {
      const row = sql.split('\n').filter(line=>line.toLowerCase().includes(quest))
      if (row.length!==1 || !row[0].trim().endsWith('),')) throw Error('Review held Questflow row')
      sql = once(sql, row[0]+'\n', '')
    }
    sql = once(sql, '),\nraw_stats AS (', `  UNION ALL
  SELECT '${mainnet}', 'PayAI', 'solana', true
),
raw_stats AS (`)
    if (includeQuest) sql = once(sql, 'count_if(xf.added) AS added_txs\n  FROM evms.transactions',
      `count_if(xf.added OR xf.address = ${quest}) AS added_txs\n  FROM evms.transactions`)
    if (includeQuest) sql = once(sql, 'WHERE et.success', `WHERE et.success
    AND (xf.address <> ${quest} OR et.block_time >= ${after})`)
    sql = once(sql, 'count(*) AS txs, count_if(xf.added) AS added_txs\n  FROM tokens_solana.transfers st',
      dailySolanaCounts(after)+'\n  FROM tokens_solana.transfers st')
    sql = once(sql, 'WHERE st.block_time >=', `WHERE ${transferScope(after,'st.')}
    AND st.block_time >=`)
    sql = once(sql, 'registry version 2026-12-13-daily-v3.1-celo.', `registry version ${version}.`)
    sql = once(sql, "'2026-12-13-daily-v3.1-celo' AS daily_version", `'${version}' AS daily_version`)
    const current = dailyMembership(sql)
    const expected = before.flatMap(r=>r.address===quest && r.chain==='polgyon'
      ? (includeQuest ? [{...r,chain:'polygon'}] : []) : [r])
    expected.push({address:mainnet,project:'PayAI',chain:'solana',added:true})
    if (JSON.stringify(current)!==JSON.stringify(expected) ||
        new Set(current.map(r=>r.chain+'/'+r.address)).size!==current.length ||
        !current.some(r=>r.address===legacy && r.project==='PayAI'))
      throw Error('Unexpected change to daily registry')
    validateRegistry(sql)
  } else if (name==='x402Cumulative' || name==='x402Chains') {
    // tx_signer filtering and labeling must change together. Keep the others
    // under their original filters, including Questflow already on Polygon.
    const marker = `('payai',    '${legacy}', 'solana'),`
    sql = once(sql, marker, marker+`\n    ('payai',    '${mainnet}', 'solana'),`)
    if (name==='x402Cumulative') {
      // Already in the cumulative IN list. Change the label only on Polygon
      // from the same boundary, without joining the address a second time.
      const registry = "('questflow', "+quest+", 'polygon')"
      const original = sql.toLowerCase()
      // The pinned EVM registry is inlined in three subqueries.
      if (original.split(registry).length !== 4 || original.replaceAll(registry,'').includes(quest))
        throw Error('Review cumulative Questflow membership and labels')
      if (includeQuest) sql = once(sql, "        ELSE 'Other'\n      END AS facilitator\n  FROM tokens.transfers",
        `        WHEN tx_from = ${quest} AND blockchain = 'polygon' AND block_time >= ${after} THEN 'Questflow'
        ELSE 'Other'
      END AS facilitator
  FROM tokens.transfers`)
      sql = once(sql, `WHEN tx_signer = '${legacy}' THEN 'PayAI'`,
        `WHEN tx_signer IN ('${legacy}', '${mainnet}') THEN 'PayAI'`)
    }
    const i=sql.indexOf('FROM tokens_solana.transfers')
    if (i<0 || i!==sql.lastIndexOf('FROM tokens_solana.transfers')) throw Error('Unexpected transfer scope')
    const predicate=name==='x402Cumulative' ? 'WHERE tx_signer IN' : 'AND tx_signer IN'
    sql=sql.slice(0,i)+once(sql.slice(i),predicate,
      predicate.split(' ')[0]+` ${transferScope(after)}\n    AND tx_signer IN`)
  } else throw Error('Unaffected query '+name)
  return once(sql,'-- Agent Economy owned', `-- REVIEW ONLY. Coverage changes from ${from} UTC. Requires matching receipts and cutover.\n-- Based on the existing Agent Economy owned`)
}
