# Virtuals and ERC-8004 checks · 21 December 2026

The original snapshot is [64e594f](https://github.com/realdora/agenteconomy/tree/64e594fc96bc726591268b6864ad848572e346d5). All dates below use UTC. This repair needs no Dune query or scheduler change.

## Virtuals

A 503 on the Base request caused the launch collector to retain the December 20 snapshot. On December 21, the primary and secondary Virtuals hosts returned the same chain, first result ID and pagination total for Base (59,873), Solana (618) and Ethereum (2). The collector accepted 60,493 from the primary and reproduced it via a simulated primary outage and live secondary requests. Each attempt starts all three networks on one host. The secondary provides another access path to the same provider. A source-wide error can affect both.

Count consecutive collection failures in the persisted web feed. The monitor records the first transport failure without sending email while the last usable launch snapshot is within 54 hours. The second failed scan, an expired or missing snapshot or a rejected response from both attempts warrants attention immediately. Repeated reads do not increment the counter. Registrations and directory aggregates continue to share their own incident.

The legacy ACP directory did not resolve. Preserve registrations from December 17 and per-agent job and volume totals from December 16 with separate dates. The existing DNS cooldown remains 24 hours. The independent [JOB metric](https://api.acp.virtuals.io/metrics?metricType=JOB&granularity=1d) agreed with daily EVM completions on all 28 days from November 23 through December 20 (163 events). This is a cross-check for that window only. [Agent discovery](https://os.virtuals.io/acp/cli/client-workflow) has not been verified to reproduce the full registration universe or the sum across both sides of jobs.

## Elysium source repair

The registry already includes these events. Only the URI breakdown was missing them. The 3-day rolling scan had moved on by the time the registry caught up. Keep the main feed, baseline, original collection receipts, latest week and frozen reports unchanged.

| Date | Source before | Elysium events | Source after and registry |
| --- | ---: | ---: | ---: |
| 2026-11-28 | 1,441 | 208 | 1,649 |
| 2026-11-29 | 1,365 | 213 | 1,578 |
| 2026-11-30 | 1,406 | 199 | 1,605 |

The audit used Elysium chain 99901. The Kinetiq and dRPC public endpoints agreed on the eight block hashes immediately before and at the four UTC boundaries in [elysium.json](elysium.json). The Kinetiq endpoint supplied 223 adjacent eth_getLogs responses of up to 10,000 blocks each. Every log had the Registered topic, its date inside the correct half-open interval, a distinct transaction hash and a distinct transaction/log key. The 620 logs yielded eight day, contract and source groups using the production [URI rules](../../../scripts/dune/erc8004-sources-window.sql). Raw profile data and wallet addresses are excluded from this repository. The digest covers sorted event records as defined in [evidence](elysium.mjs).

Every chain and day agrees with the [independent December 14 Dune replay](../verification-20261214/dune/). Normal comparison now matches 255 of 259 days. Earlier Git snapshots extend the comparison to 319 of 328 days. January 26 and 27 have no source row and are excluded. March 12, 25, 26, 27 and 30 still differ by ten registrations in total. April 7, May 5, July 4 and September 16 differ by 6,138. Retain the published series pending a separate review. The early snapshots contain no event-level ledger for a direct historical set comparison.

## Safe replay and release

Run with Node 24 and the original commit available locally. Run the tests manually from the repository root.

```sh
node --test ops/audit/verification-20261221/elysium.test.mjs
node ops/audit/verification-20261221/elysium.mjs > /tmp/ae-coverage-replay.json
cmp public/coverage-extensions.json /tmp/ae-coverage-replay.json
```

With a local raw capture, supply its path as the first argument to verify the digest and source groups before replay. Never redirect output onto the input file. Before merging, reapply against the latest feeds and compare unaffected fields. If the 35-day detail window has moved past the target, use the verified frozen snapshot for its three daily breakdowns and keep current recent rows. The replay deliberately stops when the input detail is incomplete. Never restore an entire outdated feed. The rolling collector refuses a regression to the old missing counts after recovery.

Deploy the collector and dashboard before enabling the revised monitor. Keep the scheduler unchanged. Check the next scheduled web collection and verify timestamps and incident state without forcing a run. Update both sites' release notes together at release, retaining the pinned creator entry.
