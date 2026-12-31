# x402 address coverage review

This observer is independent of collection, deployment and Cloudflare alerts. It compares 35 fixed public endpoints with the three reviewed SQL files in the checkout. It sends no API keys, executes no SQL and makes no registry, feed or notification changes. The worker's existing Coinbase and PayAI alarms stay separate.

## Run

Use Node 24 from the repository root. Tests are offline. Each live run reads each approved endpoint once with four concurrent requests, no redirects and a 2 MiB response limit. Use a new output directory.

```sh
node --test ops/coverage-watch/*.test.mjs
node ops/coverage-watch/run.mjs /tmp/coverage-01
node ops/coverage-watch/run.mjs /tmp/coverage-02 /tmp/coverage-01/history.json
```

The first run uses the Dec 14 audit and the Dec 28 radar extract. The extract retains only project, endpoint, HTTP status, signers and fee-payer pairs from the public review. Both inputs have day precision. The original 36 endpoints remain replayable. Live requests use the reviewed subset plus Meridian’s /v1/supported endpoint. Dexter’s old redirect stays in history only. Both old and new artifacts are checked against the exact roster. Changes to endpoints require review. The date of the first observation is a lower bound on our evidence and cannot establish the date of activation.

After separate approval to publish, run the workflow manually on main first. The scheduled job is disabled until ADDRESS_COVERAGE_WATCH is set to 1. Its proposed cadence is Wednesdays at 13:37 UTC. The read-only GitHub token is scoped to the prior artifact retrieval step. Weekly runs continue from the last successful main run. If that artifact has expired or cannot be read, recover the last reviewed history before continuing. Artifacts last 60 days. Keep an offline copy before pausing longer. GitHub artifacts contain public chain identifiers. No alert email or deployment runs from this job.

## Interpreting results

* history.json keeps each network, address, role and source URL with first and last observations. Effective dates and retirement reasons remain null pending independent transaction and operator evidence. A failed endpoint, absent network group or invalid address list holds the last observation. Missing from a returned list is reviewable and does not establish retirement.
* matrix.json merges repeated aliases within a project, including the two Dexter URLs. Signer, fee payer and facilitatorAddress are separate roles. A facilitator declaration alone stays out of the missing signer count. A wildcard does not identify a mainnet. Known test networks and unmapped networks are separate. A missing fee payer or an observed signer does not establish lost payments.
* SQL membership is checked against manifest hashes, with each table's version and frozen cutoff. The daily EVM join requires the listed chain. The other tables can match addresses across EVM networks, subject to the Coinbase Base filter. A cross-network match is flagged for review. The tables count different units. Their sum has no interpretation.
* summary.md separates disclosure changes from standing differences. Review sustained changes, attribution conflicts and a successful mainnet transaction sample before proposing any SQL edit. Never add addresses or rewrite history from this list alone. For a confirmed out-of-scope payer, verify the signature, time, fee payer, token accounts, instruction keys and volume before preparing an independent proposal. Frozen history requires separate approval.

## Local evidence replay

Use the separately stored December evidence pack and a verified archive restore.
The historical branch test uses synthetic inputs and needs no credentials.

```sh
node --test ops/coverage-watch/reconcile.test.mjs
node ops/coverage-watch/reconcile.mjs MATRIX_JSON RPC_SIGNATURES_JSON PAYAI_DIR ADDRESS_DIR RESTORED_ROOT 2026-12-28
```

PAYAI_DIR contains signatures-results.json with one summary per payer and day and an rpc folder of unmatched signatures. ADDRESS_DIR contains openfacilitator-tx0.json, openfacilitator-tx1.json and base-fluxa-trace.json. Amounts are integer micro-USDC. The evidence pack is specific to the audit week. Replay stops if membership, the result schema or the single-leg assumption for the newly observed payer changes. Daily row changes and distinct-signature changes are alternate views of one comparison. Match an OpenFacilitator daily count only at group level. No marketplace usage, ownership, activation date or permission to republish is inferred.
