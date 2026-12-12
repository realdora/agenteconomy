-- Standalone, unexecuted diagnostic. Keep out of the production manifest.
-- Count all production rows, then reconcile each signature and asset separately.
WITH scoped AS (
  SELECT date(block_time) AS day, tx_id, amount,
         token_mint_address = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' AS usdc,
         token_version = 'native' AS native_sol,
         from_token_account = to_token_account AS same_account
  FROM tokens_solana.transfers
  WHERE tx_signer = 'CjNFTjvBhbJJd2B5ePPMHRLx1ELZpa8dwQgGL727eKww'
    AND block_time >= TIMESTAMP '2026-12-05'
    AND block_time < TIMESTAMP '2026-12-12'
)
SELECT day, tx_id,
       count(*) AS transfer_rows,
       count_if(usdc) AS usdc_rows,
       count_if(usdc AND same_account) AS self_rows,
       count_if(usdc AND amount = 0) AS zero_rows,
       count_if(native_sol) AS native_rows,
       count_if(amount IS NULL) AS missing_amounts,
       CAST(sum(CASE WHEN usdc THEN amount ELSE UINT256 '0' END) AS varchar) AS usdc_units,
       CAST(sum(CASE WHEN native_sol THEN amount ELSE UINT256 '0' END) AS varchar) AS lamports
FROM scoped
GROUP BY 1,2
ORDER BY 1,2
