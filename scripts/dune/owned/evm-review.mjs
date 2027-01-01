// Forward-only review. These definitions are never loaded by fetch-data or build.mjs.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { validDay } from '../x402-contract.mjs'
import { correctQuestflow, quest } from './questflow.mjs'
import { dailyMembership } from './registry-lib.mjs'
import { validateRegistry } from './scope-review.mjs'

const read = f => readFileSync(new URL(f, import.meta.url), 'utf8')
const sha = s => createHash('sha256').update(s).digest('hex')
const manifest = JSON.parse(read('manifest.json'))
const ids = {x402Daily:8748139, x402Cumulative:8748138, x402Chains:8734676, x402TokenSplit:8748140}
export const brave = '0x82732c476121d9bd71b638dc0153397ad822e5a1'
export const payTo = '0xffa76529d7e733c7671190b374819d8eda2b9d04'
export const price = 5000 // micro-USDC, observed on Brave's HTTP 402 response
export const echo = '0x3be45f576696a2fd5a93c1330cd19f1607ab311d'
export const baseUSDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'
export const polygonUSDC = '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359'
const zero = '0x0000000000000000000000000000000000000000'

function replace(sql, anchor, replacement, n=1) {
  const parts = sql.split(anchor)
  if (parts.length !== n+1) throw Error('Unexpected SQL input at '+anchor)
  return parts.join(replacement)
}

// Normalize the two claims only for this signer on Base. Do not equate
// operators on other addresses, rewrite history or enroll a second signer.
export function uniqueSigners(rows) {
  const byKey = new Map()
  for (const row of rows) {
    const address = row.address.toLowerCase()
    const key = row.chain+'/'+address
    const shared = row.chain==='base' && address===echo
    if (shared && !['xecho','fluxa'].includes(row.project.toLowerCase()))
      throw Error('Review new attribution for '+key)
    const project = shared ? 'xEcho' : row.project
    const previous = byKey.get(key)
    if (previous && (!shared || previous.added!==row.added)) throw Error('Duplicate signer '+key)
    byKey.set(key,{...row,project,address})
  }
  return [...byKey.values()]
}

function dailyRegistry(sql) {
  sql = correctQuestflow(sql)
  const members = dailyMembership(sql).filter(r=>r.address.startsWith('0x'))
  const existing = members.filter(r=>r.address===echo)
  if (existing.length!==1 || existing[0].chain!=='base' || existing[0].project!=='xEcho')
    throw Error('Review xEcho registration')
  const rows = uniqueSigners([...members,{...existing[0],project:'FluxA'},
    {address:brave,project:'Brave',chain:'base',added:true}])
  const base = rows.filter(r=>r.project==='Questflow' && r.chain==='base').map(r=>r.address)
  if (base.length!==10 || rows.filter(r=>r.project==='Questflow').length!==11)
    throw Error('Review Questflow wallets')
  const marker = '  SELECT * FROM (VALUES\n'
  sql = replace(sql,marker,marker+`    (${brave}, 'Brave', 'base', true),\n`)
  validateRegistry(sql)
  const actual = dailyMembership(sql).filter(r=>r.address.startsWith('0x'))
  const keys = rs => rs.map(r=>[r.chain,r.address,r.project,r.added].join('/')).sort().join('\n')
  if (keys(actual)!==keys(rows)) throw Error('Unexpected candidate membership')
  return {sql,base}
}

// All four statements use the same leg test. The scope is deliberately
// narrower than "anything sent by the wallet". Missing USD prices stay NULL.
function legRule(base) {
  const wallets = [quest,...base].join(', ')
  return `lower(token_standard) = 'erc20' AND tx_hash IS NOT NULL AND evt_index IS NOT NULL
      AND amount_raw > 0 AND "from" <> "to"
      AND "from" <> ${zero} AND "to" <> ${zero}
      AND (
        (tx_from = ${brave} AND blockchain = 'base'
          AND contract_address = ${baseUSDC} AND "to" = ${payTo}
          AND "from" <> tx_from AND amount_raw = ${price})
        OR (
          ((tx_from = ${quest} AND blockchain = 'polygon' AND contract_address = ${polygonUSDC})
            OR (tx_from IN (${base.join(', ')}) AND blockchain = 'base' AND contract_address = ${baseUSDC}))
          AND "from" NOT IN (${wallets}) AND "to" NOT IN (${wallets})
        )
      )`
}

function dailySql(sql,from,base,version) {
  // Unlike IN in the transfer queries, a daily JOIN multiplies identical
  // signers. Collapse the shared identity before joining, never fee rows.
  sql = replace(sql,'WITH x402f_evm AS (','WITH evm_claims AS (')
  sql = replace(sql,'x402f_solana AS (',`x402f_evm AS (
  SELECT DISTINCT address, blockchain,
    CASE WHEN blockchain = 'base' AND address = ${echo} THEN false ELSE added END AS added,
    CASE WHEN blockchain = 'base' AND address = ${echo} AND lower(project) IN ('xecho','fluxa')
         THEN 'xEcho' ELSE project END AS project
  FROM evm_claims
),
x402f_solana AS (`)
  // Before the boundary, retain Base Questflow's legacy success counts and
  // keep Polygon out. After it, replace those rows with distinct receipt hashes.
  sql = replace(sql,'  WHERE et.success',`  WHERE et.success
    AND xf.project <> 'Brave'
    AND (xf.project <> 'Questflow' OR (xf.blockchain = 'base' AND et.block_time < TIMESTAMP '${from}'))`)
  const marker = "  SELECT date_trunc('day', st.block_time)"
  sql = replace(sql,marker,`  SELECT date_trunc('day', t.block_time) AS period, xf.project,
         count(DISTINCT t.tx_hash) AS txs,
         count(DISTINCT CASE WHEN xf.added OR xf.address = ${quest} THEN t.tx_hash END) AS added_txs
  FROM (
    SELECT blockchain, block_time, tx_from, tx_hash
    FROM tokens.transfers
    WHERE blockchain IN ('base', 'polygon')
      AND block_time >= CAST('{{window_start}}' AS TIMESTAMP)
      AND block_time >= TIMESTAMP '${from}'
      AND block_time < CAST(current_date AS TIMESTAMP)
      AND tx_from IN (${[brave,quest,...base].join(', ')})
      AND ${legRule(base)}
  ) t
  INNER JOIN x402f_evm xf ON xf.address = t.tx_from AND xf.blockchain = t.blockchain
  GROUP BY 1, 2, t.blockchain
  UNION ALL
${marker}`)
  return replace(sql,manifest.queries.x402Daily.registryVersion,version,2)
}

function transfersSql(name,sql,from,base) {
  const cumulative = name==='x402Cumulative'
  // Preserve the existing IN semijoins. Adding aliases via a join would
  // multiply USD legs even if count(distinct tx_hash) stayed unchanged.
  const copies = cumulative ? 3 : 1
  const membership = `('xecho', ${echo}, 'base'),`
  for (const a of [quest,...base]) {
    const key = `('questflow', ${a}, '${a===quest?'polygon':'base'}')`
    if (sql.toLowerCase().split(key).length!==copies+1) throw Error('Mismatched Questflow registry in '+name)
  }
  sql = replace(sql,membership,`('brave', ${brave}, 'base'),\n    ${membership}`,copies)
  if (cumulative) {
    // Same hash on different chains is not a duplicate. Keep the historical
    // key for the old window and for facilitators outside this review.
    sql = replace(sql,'      block_time, tx_hash, amount_usd,','      blockchain, block_time, tx_hash, amount_usd,')
    sql = replace(sql,'SELECT CAST(tx_hash AS varchar) AS tx_hash,',
      `SELECT CASE WHEN block_time >= TIMESTAMP '${from}' AND facilitator IN ('Questflow','Brave','xEcho')
              THEN blockchain || ':' || to_hex(tx_hash) ELSE CAST(tx_hash AS varchar) END AS tx_hash,`)
    const label = `WHEN tx_from = ${echo} THEN 'xEcho'`
    sql = replace(sql,label,`WHEN tx_from = ${brave} THEN 'Brave'
        WHEN tx_from = ${quest} AND blockchain = 'polygon' AND block_time >= TIMESTAMP '${from}' THEN 'Questflow'
        ${label}`)
  }
  // Existing transfer queries match some addresses across networks. Only
  // restrict the reviewed senders, and never change their old windows.
  const marker = name==='x402TokenSplit' ? "AND block_time >= now() - interval '30' day"
    : name==='x402Chains' ? "WHERE block_time >= CAST('{{window_start}}' AS TIMESTAMP)"
    : "AND block_time >= CAST('{{window_start}}' AS TIMESTAMP)"
  const end = sql.indexOf('FROM tokens_solana.transfers')
  const cut = end===-1 ? sql.length : end
  return replace(sql.slice(0,cut),marker,`${marker}
    AND (CASE
      WHEN block_time < TIMESTAMP '${from}' THEN tx_from <> ${brave}
      WHEN tx_from IN (${[brave,quest,...base].join(', ')}) THEN (
        ${legRule(base)}
      )
      ELSE TRUE END)`) + sql.slice(cut)
}

export function reviewSql(source,from) {
  if (!validDay(from)) throw Error('Invalid review date')
  for (const name of Object.keys(ids)) {
    const q = manifest.queries[name]
    if (q.queryId!==ids[name] || sha(source[name])!==q.sqlSha256 ||
        source[name].toLowerCase().includes(brave)) throw Error('Check pinned inputs for '+name)
  }
  const {sql,base} = dailyRegistry(source.x402Daily)
  const version = from+'-evm-brave-questflow-v1'
  const output = {}
  for (const name of Object.keys(ids)) {
    const candidate = name==='x402Daily' ? dailySql(sql,from,base,version) : transfersSql(name,source[name],from,base)
    output[name] = `-- OFFLINE REVIEW ONLY. ${version} from ${from} UTC. Base definition follows.\n`+candidate
  }
  return output
}

export function currentSql() {
  return Object.fromEntries(Object.keys(ids).map(name=>[name,read(manifest.queries[name].generated)]))
}

export function preview(from, data, baselines, today) {
  const days = [data.x402.daily.at(-1).day,data.x402.chainsAsOf.slice(0,10),today]
  for (const [name,id] of Object.entries(ids)) {
    const q = data.meta.queries[name]
    if (q.queryId!==id) throw Error('Unexpected published query for '+name)
    days.push(q.executedAt.slice(0,10))
  }
  if (!validDay(from) || days.some(d=>!validDay(d) || d>=from) ||
      ['x402','x402Daily','x402Chains'].some(k=>!validDay(baselines[k].cutoff)||from<baselines[k].cutoff))
    throw Error('Choose a future UTC date beyond the published windows')
  const sql = reviewSql(currentSql(),from)
  const queries = {}
  for (const [name,id] of Object.entries(ids))
    queries[name]={id,current:manifest.queries[name].sqlSha256,candidate:sha(sql[name])}
  return {sql,review:{active:false,from,queries,brave:{chain:'base',address:brave,payTo,price,asset:baseUSDC},
    shared:{chain:'base',address:echo,countAs:'xEcho',claims:['xEcho','FluxA'],ownerConfirmed:false},
    questflow:{polygonSigner:quest,assets:{base:baseUSDC,polygon:polygonUSDC},excludeInternal:true}}}
}
