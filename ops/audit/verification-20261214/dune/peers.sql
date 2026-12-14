-- Verify four networks and six pending ownership or coverage claims.
-- Keep other senders in a separate group to check daily network coverage.
WITH cohort (label, chain_name, sender) AS (VALUES
 ('FluxA-xEcho','base',0x3be45f576696a2fd5a93c1330cd19f1607ab311d),
 ('Obol','base',0xd744494e28b01073514ebc89987b305001ed257a),
 ('Obol','ethereum',0xd744494e28b01073514ebc89987b305001ed257a),
 ('Ultravioleta','ethereum',0x103040545ac5031a11e8c03dd11324c7333a13c7),
 ('Ultravioleta','bnb',0x103040545ac5031a11e8c03dd11324c7333a13c7),
 ('Ultravioleta','arbitrum',0x103040545ac5031a11e8c03dd11324c7333a13c7)
), scoped AS (
 SELECT 'base' AS chain_name, date(block_time) AS day, block_time,
         CASE WHEN "from" IN (0x3be45f576696a2fd5a93c1330cd19f1607ab311d,0xd744494e28b01073514ebc89987b305001ed257a) THEN "from" END AS sender, hash, success
 FROM base.transactions
 WHERE block_time >= TIMESTAMP '2026-12-09' AND block_time < TIMESTAMP '2026-12-14'
 UNION ALL
 SELECT 'ethereum' AS chain_name, date(block_time) AS day, block_time,
         CASE WHEN "from" IN (0xd744494e28b01073514ebc89987b305001ed257a,0x103040545ac5031a11e8c03dd11324c7333a13c7) THEN "from" END AS sender, hash, success
 FROM ethereum.transactions
 WHERE block_time >= TIMESTAMP '2026-12-09' AND block_time < TIMESTAMP '2026-12-14'
 UNION ALL
 SELECT 'bnb' AS chain_name, date(block_time) AS day, block_time,
         CASE WHEN "from" IN (0x103040545ac5031a11e8c03dd11324c7333a13c7) THEN "from" END AS sender, hash, success
 FROM bnb.transactions
 WHERE block_time >= TIMESTAMP '2026-12-09' AND block_time < TIMESTAMP '2026-12-14'
 UNION ALL
 SELECT 'arbitrum' AS chain_name, date(block_time) AS day, block_time,
         CASE WHEN "from" IN (0x103040545ac5031a11e8c03dd11324c7333a13c7) THEN "from" END AS sender, hash, success
 FROM arbitrum.transactions
 WHERE block_time >= TIMESTAMP '2026-12-09' AND block_time < TIMESTAMP '2026-12-14'
), grouped AS (
 SELECT chain_name, day, sender, min(block_time) AS first_time, max(block_time) AS last_time,
        count(*) AS observations,
        count(DISTINCT IF(sender IS NOT NULL,hash)) AS distinct_txs,
        count_if(sender IS NOT NULL AND success) AS successful_txs,
        count_if(sender IS NOT NULL AND NOT success) AS failed_txs
 FROM scoped
 GROUP BY 1,2,3
)
SELECT g.chain_name, g.day, coalesce(c.label, 'other senders') AS label,
       g.first_time, g.last_time, g.observations, g.distinct_txs, g.successful_txs, g.failed_txs
FROM grouped g LEFT JOIN cohort c ON g.chain_name=c.chain_name AND g.sender=c.sender
ORDER BY 1,2,3
