-- Standalone, unexecuted diagnostic. Keep out of the production manifest.
-- One row per signature. Reconcile locally before aggregating by day.
-- Do not remove self transfers or non-USDC rows from the production comparison.
SELECT date(block_time) AS day, tx_id,
       count(*) AS transfer_rows,
       count_if(token_mint_address = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v') AS usdc_rows,
       count_if(token_mint_address = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
                AND amount IS NULL) AS missing_usdc_amounts,
       CAST(sum(CASE WHEN token_mint_address = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
                     THEN amount ELSE UINT256 '0' END) AS varchar) AS usdc_units
FROM tokens_solana.transfers
WHERE tx_signer = 'CjNFTjvBhbJJd2B5ePPMHRLx1ELZpa8dwQgGL727eKww'
  AND block_time >= TIMESTAMP '2026-12-05'
  AND block_time < TIMESTAMP '2026-12-12'
GROUP BY 1,2
ORDER BY 1,2
