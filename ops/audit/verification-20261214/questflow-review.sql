-- Unexecuted diagnostic. Same transaction grain as the daily feed.
-- Use a separate query. Never add these to cumulative volume or to the daily result.
SELECT date_trunc('day', et.block_time) AS period,
       count(*) AS successful_txs, count(DISTINCT et.hash) AS distinct_txs
FROM evms.transactions et
WHERE et.blockchain = 'polygon'
  AND et."from" = 0x4a288fa07fc40f701e4fd2620f0a14338e12a4d7
  AND et.success
  AND et.block_time >= TIMESTAMP '2026-12-09'
  AND et.block_time < CAST(current_date AS TIMESTAMP)
GROUP BY 1
ORDER BY 1
