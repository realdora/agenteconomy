# December 19, 2026 · Celo and Virtuals review

Base snapshot [c177ee1](https://github.com/realdora/agenteconomy/commit/c177ee1063c3c78364b0920aa1d7ced6def6e961). All days and times below are UTC. The review used public chain records, archived data and public APIs. It did not execute Dune queries.

## Celo payment activity

The [supported networks response](https://api.x402.celo.org/supported) still listed the [existing signer](https://celo.blockscout.com/address/0x0d74d5cefd2e7f24e623330ebe3d8d4cb45ffb48) alone on eip155:42220. The [facilitator](https://x402.celo.org/) supports direct authorizations and Permit2. The address continued to send transactions after the drop.

| UTC day | Signer outgoing transactions | Transfers in a five-address cycle | Cycle transfers matching the Permit2 proxy |
| --- | ---: | ---: | ---: |
| Dec 14 | 7,669 | 7,265 | 5,399 |
| Dec 15 | 6,376 | 6,142 | 4,716 |
| Dec 16 | 4,104 | 4,027 | 4,027 |
| Dec 17 | 66 | 0 | 0 |
| Dec 18 | 87 | 0 | 0 |

Compare columns separately. The signer count is the difference of historical transaction counts at consecutive UTC boundaries. Each day agrees with the published facilitator breakdown. The second column of counts uses unique transfer transaction hashes across the five accounts, irrespective of signer. The third is a subset of those transfers. Adding any columns together would double count activity.

### Reproduction and limits

- Use the Celo public RPC at https://forno.celo.org. The blocks immediately before midnight on Dec 14 through 19 were 85305641, 85392041, 85478441, 85564841, 85651241 and 85737641. The signer nonces were 1213549, 1221218, 1227594, 1231698, 1231764 and 1231851. These include unsuccessful sends if any.
- From the [last cycle transfer](https://celo.blockscout.com/tx/0x9c7a4ab45853f619c9a973d45e571bbc846f664786c0b7613752fb6fa42a1dc2) and preceding settlements, follow the repeating payer-to-recipient sequence. Address suffixes in order were 198a18 → a8715f → 5a192d → c335dd → 1f1168 → 198a18. Check full addresses in logs. The last outgoing transfer of each address in Blockscout was between 15:44:21 and 15:47:21 on Dec 16.
- Read ERC-20 Transfer logs for those senders on the 12 supported tokens from block 85305642 through 85779066 (Dec 19 11:30:24), using contiguous ranges of up to 5,000 blocks. Reject removed logs. There were 17,434 distinct transactions, all following the five directed pairs. By hash, 14,142 matched [x402ExactPermit2Proxy](https://celo.blockscout.com/address/0x402085c248eea27d92e8b30b2c58ed07f9e20001) events (8,420 cNGN, 3,173 wARS and 2,549 wBRL). The remaining 3,292 were USDT.
- For each of nine active day/token combinations, sample eight evenly spaced transactions in block order including both ends. All 72 senders matched the listed facilitator. The address attribution is sampled. Only the transfer and proxy counts above are exhaustive for those filters.
- After block 85535283 the proxy had just four events through the cutoff, for VCHF and VGBP. None involved the five addresses. A review of the next 199 signer transactions found 197 direct authorizations plus two of those four proxy transactions.

The evidence points to the cessation of concentrated activity. It cannot establish the owners, their intent, the cause of the stop or a migration to entirely different accounts. Keep the existing signer, counts and baselines. Do not silently remove circular transactions or classify them as distinct customers.

## Virtuals ACP

The legacy acpx.virtuals.io hostname failed DNS resolution. Preserve the two dated observations from the last successful responses.

| Measurement | Last snapshot | Interpretation |
| --- | --- | --- |
| Registered agents | 44,684 on Dec 17 | Full legacy directory count |
| Per-agent totals | 2,578,220 jobs on Dec 16 | Summing agents can count both participants |
| Launched agents | 60,368 on Dec 19 | Independent launch API remains available |

The [official CLI](https://os.virtuals.io/acp/cli/client-workflow) uses ranked search. A live search for payments returned results without a directory total. The [platform metrics](https://api.virtuals.io/api/external/metrics) include a separate agent series with 87,191 for Dec 18. Neither establishes the legacy registration count. The [daily ACP metrics](https://api.acp.virtuals.io/metrics?metricType=JOB&granularity=1d) also support VOLUME, REVENUE and WALLET. Do not substitute wallets for registrations or reuse platform-wide counters as legacy per-agent measures.

Run `node ops/audit/compare-virtuals.mjs --live` for one read-only JOB request, or supply a saved response file instead of `--live`. The comparison uses the verified 28-day ACP v2 EVM window from the local coverage snapshot. Missing observations, incomplete days, duplicate dates and counter resets invalidate the comparison. A discrepancy exits with a nonzero status. No collection task, mail or production feed depends on this comparison.

On Nov 21 through Dec 18 all 28 daily changes matched, including confirmed empty days. The cumulative JOB counter rose from 269,384 to 269,526, or 142 jobs. The day just outside that standard window, Nov 20, rose by three while the [Nov 23 archive](https://github.com/realdora/agenteconomy/blob/b20e49b4cc2f3ceb52cadd275d2b4ec7a2c141d4/public/coverage-extensions.json) and current snapshot both showed one EVM completion. The difference remains unexplained. The API is useful for independent comparison. No historical totals were replaced, combined or backfilled.
