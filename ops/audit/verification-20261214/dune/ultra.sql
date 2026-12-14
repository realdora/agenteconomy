-- Inspect successful senders on the only two chains and day with hits.
-- Check transfer inclusion against the current cumulative address filter.
WITH tx AS (
 SELECT 'ethereum' AS blockchain, hash, block_time, "to" AS recipient, data
 FROM ethereum.transactions
 WHERE block_time >= TIMESTAMP '2026-12-13' AND block_time < TIMESTAMP '2026-12-14'
   AND "from" = 0x103040545ac5031a11e8c03dd11324c7333a13c7 AND success
 UNION ALL
 SELECT 'arbitrum' AS blockchain, hash, block_time, "to" AS recipient, data
 FROM arbitrum.transactions
 WHERE block_time >= TIMESTAMP '2026-12-13' AND block_time < TIMESTAMP '2026-12-14'
   AND "from" = 0x103040545ac5031a11e8c03dd11324c7333a13c7 AND success
), legs AS (
 SELECT blockchain, tx_hash, token_standard, contract_address, symbol, amount_raw, amount_usd
 FROM tokens.transfers
 WHERE blockchain IN ('ethereum','arbitrum')
   AND block_date = DATE '2026-12-13'
   AND tx_from = 0x103040545ac5031a11e8c03dd11324c7333a13c7
)
SELECT tx.blockchain, to_hex(tx.hash) AS txid, tx.block_time, to_hex(tx.recipient) AS recipient,
       to_hex(varbinary_substring(tx.data,1,4)) AS selector,
       legs.token_standard, to_hex(legs.contract_address) AS token, legs.symbol,
       CAST(legs.amount_raw AS varchar) AS raw_units, legs.amount_usd
FROM tx LEFT JOIN legs ON tx.blockchain=legs.blockchain AND tx.hash=legs.tx_hash
ORDER BY 1,2,6,7,9
