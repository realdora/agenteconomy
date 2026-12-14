// Offline, bounded diagnostics only. No API, query IDs or active manifest.
import {validDay} from '../x402-contract.mjs'
import {legacy,mainnet,quest,transferScope} from './scope-review.mjs'

const shift=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10)

export function impactSql(through,today,from) {
  if(![through,today,from].every(d=>validDay(d)) || through>=today || through>=from || through<'2026-12-11')
    throw Error('Use complete UTC days before the proposed boundary')
  const start = "TIMESTAMP '"+shift(through,-6)+"'"
  const polygon = "TIMESTAMP '"+shift(through,-4)+"'"
  const end = "TIMESTAMP '"+shift(through,1)+"'"
  // Use the actual post-cutover predicate over the comparison window. Count
  // legacy signatures and legacy transfer rows separately. Never price a NULL.
  const payaiImpact=`-- AUDIT ONLY. Seven closed days, current versus proposed, no writes.
WITH legs AS (
  SELECT date(block_time) AS day, tx_signer, tx_id, amount, amount_usd,
         CASE WHEN ${transferScope(start)} THEN 1 ELSE 0 END AS eligible
  FROM tokens_solana.transfers
  WHERE block_time >= ${start} AND block_time < ${end}
    AND tx_signer IN ('${legacy}', '${mainnet}')
)
SELECT day, tx_signer,
       count(*) AS scanned_legs,
       count(CASE WHEN tx_signer='${legacy}' THEN 1 END) AS old_daily_rows,
       count(DISTINCT CASE WHEN tx_signer='${legacy}' THEN tx_id END) AS old_signatures,
       sum(CASE WHEN tx_signer='${legacy}' THEN amount_usd END) AS old_priced_usd,
       count(CASE WHEN tx_signer='${legacy}' AND amount_usd IS NULL THEN 1 END) AS old_unpriced,
       count(DISTINCT CASE WHEN eligible=1 THEN tx_id END) AS new_signatures,
       sum(eligible) AS eligible_legs,
       sum(CASE WHEN eligible=1 THEN amount END) AS new_usdc,
       sum(CASE WHEN eligible=1 THEN amount_usd END) AS new_priced_usd,
       count(CASE WHEN eligible=1 AND amount_usd IS NULL THEN 1 END) AS new_unpriced
FROM legs
GROUP BY 1,2
ORDER BY 1,2
`
  // Keep the full network count as a coverage control. Aggregate transfers
  // before the join, preserving missing matches on either side explicitly.
  const questflowImpact=`-- AUDIT ONLY. Five closed Polygon days. No increase to cumulative totals.
WITH traffic AS (
  SELECT date(block_time) AS day,
         CASE WHEN "from"=${quest} THEN hash END AS tx,
         count(*) AS network_rows,
         count(CASE WHEN "from"=${quest} AND success THEN 1 END) AS successful
  FROM evms.transactions
  WHERE blockchain='polygon' AND block_time >= ${polygon} AND block_time < ${end}
  GROUP BY 1,2
), transfers AS (
  SELECT date(block_time) AS day, tx_hash AS tx, count(*) AS legs,
         sum(amount_usd) AS priced_usd, count(*)-count(amount_usd) AS unpriced
  FROM tokens.transfers
  WHERE blockchain='polygon' AND block_time >= ${polygon} AND block_time < ${end}
    AND tx_from=${quest}
  GROUP BY 1,2
)
SELECT coalesce(t.day,x.day) AS day, sum(t.network_rows) AS network_rows,
       sum(t.successful) AS daily_hits, count(x.tx) AS already_in_cumulative,
       sum(x.priced_usd) AS reclassified_usd, sum(x.unpriced) AS unpriced_legs,
       count(CASE WHEN t.successful>0 AND x.tx IS NULL THEN 1 END) AS without_transfer,
       count(CASE WHEN x.tx IS NOT NULL AND coalesce(t.successful,0)=0 THEN 1 END) AS without_success
FROM traffic t FULL OUTER JOIN transfers x ON t.day=x.day AND t.tx=x.tx
GROUP BY 1 ORDER BY 1
`
  return {payaiImpact,questflowImpact}
}
