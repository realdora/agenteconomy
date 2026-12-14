# Data review · 14 December 2026 in Madrid

The [review record](review.json) uses the original UTC timestamps. The checks took place on 13 December UTC. This is a local release candidate. No Dune execution, extra result download or historical transfer adjustment was made.

## Public sources

- The Coinbase Bazaar API reported 50,733 listings and returned 50,732 across 3,926 hosts. The terminal discrepancy persisted with smaller pages. Count only the returned records. Distinct resources can have the same URL. Exact duplicate records or a changed total trigger one fresh scan. Any unresolved middle gap or unverified end keeps the previous timestamp and marks the section stale. The one-record terminal exception requires matching tail records, an empty following page and an unchanged first page and total.
- The six npm packages and three PyPI packages yielded an estimated 1,529,828 downloads per week. Use the complete 28-day npm window and scale PyPI last_month by 7/30. The sum includes automated or repeated downloads. A valid cached basket is reused for up to 24 hours. An excessive retry delay defers that section independently.
- The 23 Radar observations run from 6 July through 7 December. The comparison date is 9 November, four weeks earlier. The scan date is independent of the fetch timestamp. The [optional editorial review](../../../scripts/commerce/README.md) runs separately and is disabled by default.

## On-chain coverage

All 35 reference file hashes matched the [earlier inventory](../verification-20261212/candidates.json). The 20 Coinbase Base addresses appear in the daily, cumulative and token queries. The official Celo signer matches the reviewed daily query. Only coverage review metadata changed in data.json and baselines.json. The frozen Celo history remains as recorded in the [prior review](../verification-20261213/README.md).

The PayAI supported response still lists a Solana mainnet fee payer missing from the daily query. The [existing investigation](../verification-20261212/README.md) documents why adding signatures to transfer rows or dropping the old payer would be unsafe. Keep the alert open until signature-level query output can be reconciled. This release does not change SQL or paid schedules.

The R2 archive contains the 12 December token aggregate. Its exact share is below 100% despite the rounded display. The 13 December execution and count differ. Leave the latter approximate until a valid unrounded result is available. The routine freshness response may restore the inputs only when the query, execution, timestamp, complete single row, payment count and rounded share all match. No new request is made.

## Release checks

Use the newest main data when integrating. Recheck the affected sections if a scheduled commit has landed. Never replace a newer snapshot with this review copy. Build both previews against the same five inputs. Compare the website and Dashboard counts, source links, week dates and support entries before switching production. The [creator check](../../creator-monitor/README.md) remains off until the production handoff.

Offline checks include the collector harness, source and monitor tests, the generated SQL check, a 14-page Dashboard build, a fresh website build, and desktop and mobile checks of the three affected page pairs. A local Chrome run decoded all 11 QR selections and caught a changed destination. Notification tests used fake recipients and a stub transport.
