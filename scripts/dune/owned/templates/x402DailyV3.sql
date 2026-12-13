-- Keep the original chain and sender joins. Only the reviewed additions
-- have a start date. added_txs is a subset of txs for reconciliation.
WITH x402f_evm AS (
  SELECT address, project, blockchain, project = 'Celo' AS added FROM query_6054244
  UNION ALL
  SELECT * FROM (VALUES
    (0xb2bd29925cbbcea7628279c91945ca5b98bf371b, 'PayAI', 'base', true),
    (0x1363c7ff51ccce10258a7f7bddd63baab6aaf678, 'DayDreams', 'base', true),
    (0x12343e649e6b2b2b77649dfab88f103c02f3c78b, 'pieverse', 'base', true),
    (0x402feee072d655b85e08f1751af9ddbcd249521f, 'Dexter', 'base', true)
  ) AS additions(address, project, blockchain, added)
),
x402f_solana AS (
  SELECT address, project, blockchain, false AS added FROM query_6084776
  UNION ALL
  SELECT 'Hbe1vdFs4EQVVAzcV12muHhr6DEKwrT9roMXGPLxLBLP', 'OpenFacilitator', 'solana', true
),
raw_stats AS (
  SELECT date_trunc('day', et.block_time) AS period, xf.project,
         count(*) AS txs, count_if(xf.added) AS added_txs
  FROM evms.transactions et
  INNER JOIN x402f_evm xf ON xf.address = et."from" AND xf.blockchain = et.blockchain
  WHERE et.success
    AND et.block_time >= CAST('{{window_start}}' AS TIMESTAMP)
    AND et.block_time < CAST(current_date AS TIMESTAMP)
    AND (NOT xf.added OR et.block_time >= TIMESTAMP '2026-12-05')
    AND (xf.project <> 'Celo' OR et.block_time >= TIMESTAMP '2026-12-12')
  GROUP BY 1, 2

  UNION ALL

  SELECT date_trunc('day', st.block_time) AS period, xf.project,
         count(*) AS txs, count_if(xf.added) AS added_txs
  FROM tokens_solana.transfers st
  INNER JOIN x402f_solana xf ON st.tx_signer = CAST(xf.address AS varchar)
  WHERE st.block_time >= CAST('{{window_start}}' AS TIMESTAMP)
    AND st.block_time < CAST(current_date AS TIMESTAMP)
    AND (NOT xf.added OR st.block_time >= TIMESTAMP '2026-12-05')
  GROUP BY 1, 2
)
SELECT period, project, sum(txs) AS txs, sum(added_txs) AS added_txs,
       '2026-12-13-daily-v3.1-celo' AS daily_version
FROM raw_stats
GROUP BY 1, 2
ORDER BY 1 DESC, 3 DESC
