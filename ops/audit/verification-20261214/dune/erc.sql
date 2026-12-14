-- Historical diagnostic. Group by event identity before any rollup.
-- Match the existing ERC-8004 scope and preserve multiple logs per transaction.
WITH events AS (
  SELECT block_date AS day, blockchain, tx_hash, "index" AS log_index,
         count(*) AS copies, min(block_time) AS event_time,
         count(DISTINCT contract_address) AS emitters,
         count_if(contract_address=0x8004a169fb4a3325136eb29fa0ceb6d2e539a432) AS canonical
  FROM evms.logs
  WHERE block_date IN (DATE '2026-04-07', DATE '2026-05-05', DATE '2026-07-04',
                       DATE '2026-09-16', DATE '2026-11-28', DATE '2026-11-29', DATE '2026-11-30')
    AND topic0 = 0xca52e62c367d81bb2e328eb795f7c7ba24afb478408a26c0e201d155c449bc4a
    AND blockchain NOT IN ('sepolia','goerli','mumbai','amoy','holesky')
  GROUP BY 1,2,3,4
)
SELECT day, blockchain, sum(copies) AS observed_rows,
       count(*) AS distinct_events, count(DISTINCT tx_hash) AS distinct_txs,
       count_if(tx_hash IS NULL OR log_index IS NULL OR emitters <> 1) AS invalid_keys,
       sum(canonical) AS canonical_rows,
       count_if(day=DATE '2026-07-04' AND event_time < TIMESTAMP '2026-07-04 07:52:43.20555') AS before_freeze
FROM events
GROUP BY 1,2
ORDER BY 1,2
