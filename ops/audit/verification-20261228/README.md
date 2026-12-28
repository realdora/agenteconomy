# Tempo mainnet • 2026-12-28

Replayed the public [Tempo RPC](https://rpc.tempo.xyz) at the head in
[the original snapshot](https://github.com/realdora/agenteconomy/blob/a78f4d4d262872db8c9342e3e219d57eb90184f1/public/tempo-data.json).
The [channel specification](https://tempo.com/docs/concepts/payments/payment-channels)
and [mppx 0.24.2 ABI](https://github.com/wevm/mppx/blob/mppx%400.24.2/src/tempo/session/precompile/escrow.abi.ts)
identify the Reserve emitter. The legacy ABI is still necessary.

- Chain 4217, blocks 9,764,000 through 56,003,964 inclusive. Both addresses in
  every request, 463 contiguous ranges of up to 99,999 blocks each, no topic
  filter. Repeated the ranges starting at 31,563,782, 32,063,777 and 31,963,778
  in halves. All 9,448, 8,825 and 8,608 logs matched respectively. This tests
  range consistency, with no second independent provider.
- The first observed Reserve log was a ChannelOpened in block 24,458,546 on
  June 10 at 00:19:41 UTC. Receipt 0x20bf7ebfa27cc1ffc390d73c40ea02109b482b31d2e7632c5292656030c277b1
  succeeded. This does not date precompile activation.
- The previous full Stream count reconciled to 48,681. Exact block times moved
  18, 2 and 1 events to the following UTC day on April 16, July 2 and July 6.
  The Reserve added 521,228 events (276,565 opens, 226,792 settlements, 11,778
  top-ups, 4,331 closes and 1,762 close requests). No commitment metadata was
  counted. Zero shared transaction hashes across the two contracts.
- 569,909 logs by 03:53 UTC, including 128 on the partial head day.
  3,247 distinct payer and 371 payee addresses across the two contracts.
  285 complete UTC days from March 18 to December 27. The March 17 start
  day is also partial. Independent raw-log aggregation matched all 287 daily
  buckets and both address unions. The Dec 21–27 window has 3,296 events,
  including 2,746 top-ups and 321 settlements. Events are not payment counts.
- The six unmodified RPC logs in tempo-sample.json exercise the observed
  December 14–27 signatures. Run node --test scripts/tempo-index.test.mjs
  scripts/quality/activity.test.mjs after npm ci --ignore-scripts.
  The live collector must independently reproduce both checkpoint counts
  and the last published per-contract prefix. On failure retain the previous
  pair of feeds and investigate. Do not copy replay outputs into production.
- Totals include both partial endpoints. Only closed days are charted.
  Monthly editions use a separate comparison key. No published report is
  rewritten. Keep the two JSON feeds together when publishing or reverting.

## PayAI Solana

The [supported endpoint](https://facilitator.payai.network/supported) listed
CjNFTjvBhbJJd2B5ePPMHRLx1ELZpa8dwQgGL727eKww on Dec 28. The pinned daily
8748139, cumulative 8748138 and chain 8734676 definitions still only include
the earlier PayAI signer on Solana. The query checks are against repository
definitions, not remote execution receipts. Public coverage and monitor
checks reference those definitions independently.

A seven-page finalized signature walk found 6,443 successful mentions
from Dec 21 to Dec 27 inclusive. Three positive transfer samples do not
establish the fee payer or qualifying USDC legs of all signatures.
Do not add this count to any published series. Generate an offline
payai-only preview using scripts/dune/owned/preview-scope.mjs with a new
prospective boundary after the most recent published and frozen days.
Keep the existing Dune queries and baselines until authorized comparison
of all three definitions, signer roles, batches and pricing. A coordinated
switch must update all signer lists and versions in payai-coverage.mjs
with the reviewed definitions. See ../verification-20261214/dune/README.md.

## Local follow-up on December 28

A separate read of the same RPC through block 56,055,000 (11:28:48 UTC,
hash `0x318d35c20334d0d4fe942b4295ff4ad424da0ea2cceae41295577cf9a7f4c7f1`)
covered 463 ranges. Re-aggregating the prefix through 56,003,964 independently
reproduced the 287 dates in the handoff, including per-contract counts and
unique addresses. All 3,804 logs in the two-week reference matched. The
additional 367 Reserve records belong to the still-open Dec 28 UTC day.
The new total at the later block is 570,276 (48,681 Stream and 521,595
Reserve). The last seven complete dates had 203 active channels, deduplicated
by emitter and channel ID, 174 opens, 55 closes, 2,746 top-ups and 321
settlements. Neither a channel nor an event identifies a unique buyer.

The Dec 21–27 signature archive contained 284, 320, 465, 3,159, 758, 764 and
693 distinct finalized non-error mentions by day. Including the three
original transactions, 34 full transactions from Dec 27 passed signer and
transfer checks before public RPC throttling. The remaining 6,409 have no
full-transaction check here. No extrapolation or change to published amounts.

Diagnostic SQL remains offline. If later authorized, check existing
receipts first. Require the complete result_rows count and unique signatures
before comparing paid transactions against the signature archive by UTC day,
signature and slot. Investigate signer mismatches, missing batches, transfers
without raw rows, missing prices and unmatched mentions before a release.
The filtered query cannot establish why a mention lacks a payer match.
Do not sum the two signer populations with existing published totals.
No production SQL, historical series or frozen editions changed in this review.
