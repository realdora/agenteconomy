-- Standalone diagnostic only. This file is outside the production manifest.
-- Match daily transfer rows and distinct transfer signatures separately.
WITH days AS (
  SELECT day
  FROM UNNEST(sequence(DATE '2026-12-05', DATE '2026-12-11')) AS d(day)
), per_signature AS (
  SELECT date(block_time) AS day, tx_id, count(*) AS legs,
         count_if(token_mint_address = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v') AS usdc_legs
  FROM tokens_solana.transfers
  WHERE tx_signer = 'CjNFTjvBhbJJd2B5ePPMHRLx1ELZpa8dwQgGL727eKww'
    AND block_time >= TIMESTAMP '2026-12-05'
    AND block_time < TIMESTAMP '2026-12-12'
  GROUP BY 1, 2
)
SELECT d.day, coalesce(sum(t.legs), 0) AS transfer_rows,
       count(t.tx_id) AS transfer_signatures,
       count_if(t.legs > 1) AS multi_leg_signatures,
       coalesce(sum(t.usdc_legs), 0) AS usdc_rows
FROM days d LEFT JOIN per_signature t ON d.day = t.day
GROUP BY 1
ORDER BY 1
