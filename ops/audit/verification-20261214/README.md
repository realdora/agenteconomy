# P0 data review · 14 December 2026

[Follow-up Dune reconciliation](dune/README.md) records the later read-only diagnostics and remaining release decisions. No production query was changed.

[Read the six-part comparison with 93085ea](P0-comparison.md) for the later audit, including the July freeze, the held weekly change and the new pagination checks. The numbers below describe the earlier d73bdc0 snapshot.

This local candidate includes the scheduled updates through Git commit `1704fc5`. The [earlier check](review.json) was captured on 13 December at 23:51 UTC. The measurements below supersede its catalog, download estimate and token precision. The active Dune query definitions, x402 and ERC-8004 cumulative counts, amounts, frozen history and existing update schedules are unchanged. No paid queries were executed for this review.

## Public sources

At 10:01 UTC the [Coinbase Bazaar endpoint](https://api.cdp.coinbase.com/platform/v2/x402/discovery/resources) returned 50,791 rows in 51 pages. Rows 50,000 and 50,001 contained the exact same listing. Five follow-up reads checked both sides at a page size of 100, the final partial page, the following empty page and the start. Replaying all [56 page digests](bazaar.json) gives **50,790 distinct listings on 3,932 provider hosts**. Different listings may use the same URL. Directory entries do not establish paid activity.

A single boundary repeat must survive these checks. A short terminal response has its own check. The collector rejects combined anomalies, changes during verification, repeated non-boundary rows and incomplete pages. On failure it preserves the last verified section and date while other inputs continue refreshing.

The scheduled estimate for six npm and three PyPI packages is 1,528,401 downloads per week. The 23 Radar observations run from 6 July through 7 December. The four-week comparison uses 9 November.

## ERC-8004

The registry and card-host scan overlap on 250 complete days from 6 April through 11 December. They agree on 243. The registry snapshot from 12 December cannot certify that entire day. The short comparison for the most recent source query is separate from the full historical reconciliation.

| UTC day | Published registrations | Host scan | Scan minus published |
| --- | ---: | ---: | ---: |
| 7 Apr | 5,928 | 5,931 | +3 |
| 5 May | 303 | 1,032 | +729 |
| 4 Jul | 1,203 | 6,582 | +5,379 |
| 16 Sep | 2,983 | 3,010 | +27 |
| 28 Nov | 1,649 | 1,441 | −208 |
| 29 Nov | 1,578 | 1,365 | −213 |
| 30 Nov | 1,605 | 1,406 | −199 |

The [Git history](erc-transitions.json) records the first observed count and each change for these days. The earlier four pairs diverge in the first comparable snapshots. The July cutoff was advanced before the day closed. The exact full-day event set and the causes of the other three differences remain unresolved. The last three matched initially. On 6 December, `facb128` froze a revised registry window covering 27 November through 1 December. In this window the registry gained 620 more observations than the source scan. Elysium accounts for the entire net chain difference. The daily differences sum to the same amount. Aggregates cannot identify individual events or prove the chain of each day's difference. The [replay](erc-replay.mjs) rejects that freeze and accepts all three subsequent freezes through 8 December.

The registry alone supplies the headline. Exact known pairs remain visible for review. New differences or missing days preserve the prior source snapshot and flag the failed run. A freeze must match the new complete days, the chain breakdown, the previous frozen records and the exact total increment. The recurring collector can defer that freeze independently. The manual month-end tool applies the same checks. Do not patch historical counts from the difference alone.

## x402 coverage

- The [36 public endpoints](facilitators.json) yielded 12 structured responses, eight with signers. Of 64 network/address claims, 16 matched the daily registry, five were absent, one conflicted and 42 used wildcards or networks outside the comparison. A response without signers provides no evidence of inactivity. Coinbase returned 401 and Questflow returned 302. The earlier independent reference-file review matched 35 digests, the 20 Coinbase Base signers and the Celo daily signer.
- The five unlisted pairs concern Obol on Base and Ethereum, and Ultravioleta DAO on BNB, Ethereum and Arbitrum. FluxA reports a Base sender attributed to xEcho. Require attribution and settlement evidence before adding or moving any pair.
- The 14 December archive captured saved query 8748139 version 3. Its SQL matches local v3.1 and uses `polgyon` for Questflow. This fails the chain join. The [spelling-only control](../../../scripts/dune/owned/candidates/x402DailyQuestflow.sql) changes just the spelling and daily version. It retains Celo and all other boundaries. The [diagnostic](questflow-review.sql) starts at the audited 9 December cutoff. Check the current cutoff again before rollout. Compare successful transactions with unique hashes and verify both daily and cumulative attribution. Never add a daily correction to the cumulative amount.
- The [PayAI replay](../verification-20261212/payai-solana-check.mjs) covers 5–11 December. It found 3,131 indexed signatures, one excluded and 3,130 eligible. Of those, 3,124 include a USDC transfer, totaling 3,129 transfer instructions. The current mainnet fee payer is missing from the daily registry. Keep the existing payer and alert. The [signature-level diagnostic](../verification-20261212/payai-solana-review.sql) needs separately authorized execution before reconciliation. No signature counts were added to transfer counts.
- Neither diagnostic is active. Coordinate any approved change to 8748139 with the collector version, evidence, monitoring and release. A query-only change would break the version check.

## Backup and precision

The [restore record](restore-proof.json) covers a fresh R2 restore of 3,283 files. Independent Mac mini comparisons matched both manifests, all objects in each capture, eight query receipts and five Git feed files per day.

| Archive day | Git | Files |
| --- | --- | ---: |
| 13 Dec | `bed5804` | 112 |
| 14 Dec | `1704fc5` | 134 |

The restored collection does not contain daily manifests from 23 November through 9 December. This verification makes no claim for those dates. A captured query definition documents what was saved at capture time. It cannot alone certify which SQL ran earlier.

The 14 December archive contains the full single-row result of execution `01M9QFYCKRJBS4M3QQT60ZR9G7` from 13 December. The query ID, execution ID, timestamp, 8,044,794 payments and rounded result all match. Restoring those inputs gives a USDC volume share of 99.99989970743088%, displayed as **>99.99%**. The different 12 December execution was not substituted.

## Offline verification

Run from the data repository root with a full Git checkout. The final three commands accept local artifacts retained separately. The mini proof is the output of the same archive verifier run independently on the mini for that day.

```sh
node scripts/dune/owned/build.mjs --check
audit=ops/audit/verification-20261214
node "$audit/erc-replay.mjs"
node "$audit/facilitators.mjs"
node ops/audit/verification-20261212/payai-solana-check.mjs
node "$audit/bazaar-replay.mjs" "$SAVED_BAZAAR_PAGES"
node "$audit/archive-proof.mjs" 2026-12-14 "$RESTORED_ROOT" "$MINI_PROOF" .
node "$audit/facilitators.mjs" "$RESTORED_ROOT" --details
```

The earlier local checks covered 142 data, audit and monitoring tests, 18 simulated collector scenarios, 14 Dashboard pages, 12 website tests, a clean website build, and ten pages at 390 and 1440 pixels. Both support entries and 11 display, clipboard and QR combinations passed. A changed destination was detected. No email was sent.

## Release gates

At 10:14 UTC, the daily and chain series still ended on 12 December. The GitHub workflow was enabled and the 14 December scheduled run had not started. Preserve the missing-day alerts and check the next scheduled snapshot. Never overwrite newer automatic data with this candidate.

After approval, pair both protected previews against the same five inputs. Recheck source dates, links, month sharing and creator support. Production, diagnostic queries and paid work remain separate decisions. The [creator check](../../creator-monitor/README.md) still needs its cloud handoff. [Editorial discovery](../../../scripts/commerce/README.md) remains off.
