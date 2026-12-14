-- Questflow only. Prove the network has data on every day even without hits.
WITH scoped AS (
  SELECT date(block_time) AS day, block_time, block_number, success,
         CASE WHEN "from"=0x4a288fa07fc40f701e4fd2620f0a14338e12a4d7
           THEN to_hex(hash) END AS quest_tx
  FROM polygon.transactions
  WHERE block_time >= TIMESTAMP '2026-12-09' AND block_time < TIMESTAMP '2026-12-14'
)
SELECT day, quest_tx, min(block_number) AS min_block, max(block_number) AS max_block,
       min(block_time) AS first_time, max(block_time) AS last_time,
       count(*) AS network_rows, count(quest_tx) AS sender_rows,
       count_if(quest_tx IS NOT NULL AND success) AS successful_txs,
       count_if(quest_tx IS NOT NULL AND NOT success) AS failed_txs
FROM scoped
GROUP BY 1,2
ORDER BY 1,2
