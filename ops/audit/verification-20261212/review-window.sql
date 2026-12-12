-- Read-only diagnostic. No production writes or baseline adjustment.
-- 2026-12-05 through 2026-12-11 UTC. Missing rows do not certify zero.
WITH candidates(sender, project, already_in_cumulative) AS (
  VALUES (0xb2bd29925cbbcea7628279c91945ca5b98bf371b, 'PayAI', true),
         (0x1363c7ff51ccce10258a7f7bddd63baab6aaf678, 'DayDreams', false)
), tx AS (
  SELECT date(t.block_time) AS day, c.project, c.already_in_cumulative, t.hash,
         t.success, varbinary_substring(t.data,1,4) AS selector
  FROM base.transactions t JOIN candidates c ON t."from" = c.sender
  WHERE t.block_time >= timestamp '2026-12-05' AND t.block_time < timestamp '2026-12-12'
), legs AS (
  SELECT s.tx_hash, count(*) AS legs,
         count_if(s.contract_address=0x833589fcd6edb6e08f4c7c32d4f71b54bda02913) AS usdc_legs,
         sum(CASE WHEN s.contract_address=0x833589fcd6edb6e08f4c7c32d4f71b54bda02913
                   AND s.amount_raw>0 AND s."from"<>s."to"
                   AND s."from"<>0x0000000000000000000000000000000000000000
                   AND s."to"<>0x0000000000000000000000000000000000000000
                  THEN s.amount_raw ELSE UINT256 '0' END) AS moved_units,
         count_if(s.amount_usd IS NULL) AS unpriced, sum(s.amount_usd) AS gross_usd
  FROM tokens.transfers s JOIN candidates c ON s.tx_from=c.sender
  WHERE s.blockchain='base' AND s.block_time >= timestamp '2026-12-05'
    AND s.block_time < timestamp '2026-12-12'
  GROUP BY 1
), sol AS (
  SELECT date(block_time) AS day, tx_id, count(*) AS legs,
         count_if(token_mint_address='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v') AS usdc_legs,
         count_if(amount_usd IS NULL) AS unpriced, sum(amount_usd) AS gross_usd
  FROM tokens_solana.transfers
  WHERE tx_signer='Hbe1vdFs4EQVVAzcV12muHhr6DEKwrT9roMXGPLxLBLP'
    AND block_time >= timestamp '2026-12-05' AND block_time < timestamp '2026-12-12'
  GROUP BY 1,2
)
SELECT day, project, already_in_cumulative, to_hex(selector) AS method,
       count_if(success) AS daily_units, count_if(NOT success) AS failed_evm,
       count(legs) AS transfer_txs, count_if(usdc_legs>1) AS multi_usdc_txs,
       sum(unpriced) AS unpriced_legs, sum(gross_usd) AS gross_usd,
       count_if(success AND usdc_legs=1 AND moved_units>0) AS single_positive_usdc_txs,
       sum(CASE WHEN success AND usdc_legs=1 THEN moved_units ELSE UINT256 '0' END) AS single_positive_micro_usdc
FROM tx LEFT JOIN legs ON tx.hash=legs.tx_hash
GROUP BY 1,2,3,4
UNION ALL
SELECT day, 'OpenFacilitator', false, 'SPL', sum(legs), CAST(NULL AS bigint),
       count(*), count_if(usdc_legs>1), sum(unpriced), sum(gross_usd), CAST(NULL AS bigint), CAST(NULL AS UINT256)
FROM sol GROUP BY 1
ORDER BY 1,2,4
