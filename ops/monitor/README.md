# Daily data monitor (pilot)

## December 30 · Separate official readings, daily details and publication

Policy `2026-12-30-bazaar-independent` supersedes the older Bazaar sections below when activated. This section documents the candidate and how to verify it. A local build does not establish a production rollout.

### Collection and evidence

- Keep the existing six-hour Web workflow and its serialized job. A queued job checks out its current branch so it can see the previous run's committed scan marker. Every execution reads Coinbase's first page (`limit=20`, `offset=0`) with a 30-second budget. `x402CatalogCheck.reported` contains only the observed `pagination.total` and its UTC observation time. An accepted total is a positive integer up to 200,000. A temporary failure retains the original date and increments `missingReports` once per distinct run. Never substitute a detailed walk for a missing reading in `daily-v1`.
- Start one detailed verification on the first eligible run per UTC date, with at most 240 seconds including the existing bounded pagination checks and retries. The date comes from `scan.startedAt`. Carry the complete scan marker through failures and later same-day runs. A same-day legacy check also counts. The guard depends on a committed marker. A cancelled job before the write leaves no proof of an attempt.
- `x402Services` holds the last accepted domain snapshot and its original date. A failed walk cannot change it. `failedScans` counts failed checks, while `staleSections` flags the detail section independently. Public consumers must read the total from `reported`. Once the last accepted breakdown is 72 hours old at the feed check, omit the concentration figure. Keep the dated domain count.
- For diagnosis compare the run IDs of the check and scan, then inspect `declaration`, `scan.walks`, `failurePhase`, `failureOffset`, request/retry counts and elapsed time. If both independent passes reached comparison, `scan.difference` reports URL counts unique to each pass, distinct hosts on those URLs and hosts exclusive to the pass. Missing comparison means unknown. Keep service records, credentials and payment details out of diagnostics.

### Notification decisions

| Evidence | Response |
| --- | --- |
| Valid total and only a pagination mismatch, reorder, duplicate or interrupted walk | Keep diagnostics. At 72 hours include the dated reference in the Monday UTC maintenance mail if the official reading is current. |
| First missed official reading with a valid observation under 24 hours | Retain its date. Escalate after two distinct missed readings or when the latest accepted reading reaches 24 hours. |
| No reliable total, invalid format, a time regression, a rewritten observation, a drop of at least 20%, corrupt snapshot or conflicting service identity or terms | Alert upon detection. Preserve the baseline. Unverified walks cannot clear an identity or format incident. |
| Successful Dashboard build | Compare both published feeds and both rendered rows with the feed at the build SHA. Wrong values for identical timestamps or broken evidence alert immediately. An older or unconfirmed page has two hours from build completion to catch up. A newer callback cannot reset a pending deadline. |
| No completed Web callback for 12 hours | Record an internal watch. Keep the existing 30-hour workflow check and the independent 24-hour official deadline. |

During the transition, a previously accepted conflict or format alert carries over only if the legacy signal and the original scan run ID both match. An old detail warning cannot acknowledge a new outage of the official count.

The authenticated status includes `bazaarClock`, `bazaarPublication` and `bazaarNext`. A nominal scheduled slot is an estimate. Check GitHub for actual queued and completed runs. The existing monitor object rechecks the next outstanding deadline using its [internal alarm](https://developers.cloudflare.com/durable-objects/api/alarms/). This path only inspects saved observations and published surfaces. It cannot dispatch collectors or run Dune. Offline tests verify which alerts would be sent. Inbox delivery requires separate evidence.

### Rollout after approval

1. Release the compatible website reader first. Verify both legacy and `daily-v1` input in Preview, including retained totals and missing references.
2. Update the existing monitor with its **current live settings**. Check the actual recovery selector, schedules, mail, Mini and bindings before and after. The checked-in `DUNE_RECOVERY` default is `off` and must never silently replace an active production selector.
3. Release the Dashboard, producer and relay together. Check the next natural Web run, the next Dashboard build, a subsequent same-day lightweight check and the next UTC day's detailed attempt. Verify the build SHA, public dates, separate counters and callback IDs. Avoid manual runs for acceptance.
4. If the producer needs rollback, keep both compatible readers and the monitor in place until legacy feeds have propagated. Preserve data history, mail idempotency records, scheduler settings and the last verified snapshot.

## December 29 · Coinbase listings and domain scans

Policy `2026-12-29-bazaar-official` supersedes the older Bazaar notification rules below. The public listing count and its date come from `x402CatalogCheck.reported`. The separate `x402Services` scan supplies provider domains and concentration, with its own date. A missing declaration leaves the current total unavailable. An older successful feed without a check may use its own recorded declaration. Never compare the row count of an older scan with a newer official total.

- Keep routine duplicate URLs, pagination changes, temporary network errors and proven small shifts in diagnostics when the declaration is current. If the last accepted domain scan is at least 72 hours old, include it once in the Monday UTC maintenance digest. No separate cron or new delivery channel is required.
- Report two consecutive missed declarations from distinct runs, or an official reading aged 24 hours. Count missing declarations separately from failed scans. An ordinary scan failure with a valid declaration resets the missing count.
- Alert immediately on malformed data, inconsistent evidence, identity conflicts, unexplained large discrepancies, time regression or an official decrease of 20% or more against the last accepted declaration. Alert suppression never authorizes publishing a failed scan.
- Keep the raw web feed, existing scan and retry budget, workflow schedules and chain jobs independent of the notification policy.

## December 28 · Official Bazaar total and independent checks

The proposed `2026-12-28-bazaar-snapshots` policy makes Coinbase's declaration the only listings total on the Agent Supply page. The current scan stores the number and its observation time in `x402CatalogCheck.reported`. The table shows a dash if that reading is unavailable. Older successful snapshots can supply their own reported total. The expanded domain breakdown uses the dated, verified `x402Services` snapshot. Failed walks leave that snapshot unchanged.

A well-formed overfull final 970-wide page keeps its first response in the walk. After the existing 60-second pause, check the last page up to three times within the existing recovery deadline. When the discrepancy clears, start a complete census from zero. Never publish probe rows.

- `reference-drift` is a diagnostic only. All positions must be accounted for. Allow at most one identical adjacent overlap at a page boundary. Compare distinct URLs with the declaration from that walk. The maximum net surplus is 0.01% rounded down, with a minimum allowance of two. Later probes must retain the original total and the complete ordered suffix. Growth in those probes is subject to the same bound. The monitor independently checks counts and overlap position. Repeated occurrences stay quiet while the domain scan is under 24 hours old.
- `tail-shift` requires an unchanged total, at least 32 original rows, an exact ordered suffix through every probe, growth of 1–32 rows and excess no greater than the smaller of 100 or 0.2% of the declared count. The first-failure delay below still applies to these and other routine pagination issues.
- Changed terms, unknown duplicates, invalid declarations and unsupported large discrepancies still warrant immediate notification. A declaration cannot reset the domain scan clock. Scheduling, chain jobs and notification destinations remain unchanged.

## December 26 · Bazaar record comparison and incident escalation

The proposed `2026-12-26-catalog-identity` policy keeps the existing schedule and delivery channel. The collector ignores only top-level string titles and descriptions and string or integer refresh timestamps (`lastUpdated`) when rechecking observations. A stable comparison still includes the exact URL, identifier, method, payment terms and unknown fields. Duplicate detection in the initial walk uses the entire response record. The optional `walk.displayChanges` counts comparison events, which may include the same listing twice.

An alternate-width correction still requires 32 unchanged ordered neighbors on each side at the original positions. If both complete groups can be located in the independent response within eight positions, at least one moved, the response has unique URLs and no conflicting identity was observed, discard the block and use the existing single delayed retry. Do not merge walks. A persistent shift carries numeric evidence in `x402CatalogCheck.shift`. A successful retry records `walk.restartedAfterShift`. The time budget and retry ceiling are unchanged.

- Keep a valid prior snapshot with its original timestamp and a visible delay marker. Defer email only for the first ordinary pagination failure with a valid snapshot under 24 hours old. Notify at the second failed scan or the first inspection at or beyond 24 hours. Repeated callbacks do not increment the count.
- A failed URL or identity check, unresolved duplicate, missing evidence, unverifiable error or chain anomaly is eligible for immediate mail. A new critical signal can escalate a previously notified delay. An ongoing unchanged incident stays deduplicated. A verified refresh re-arms notifications.
- The collector and monitor can be deployed separately. An older Worker treats the new shift code as unknown and alerts conservatively. After approval, check the next regular collection and then verify Worker status and relay delivery. Do not replay old events, replace feeds manually or run production queries to test this policy.

## December 25 · Catalog scans and historical observations

The `2026-12-25-catalog-scans` policy reads the committed web snapshot on each successful Web Sources callback. The separate public snapshot check watches publication health. Monitor inspections, page builds and repeated callbacks never increment the collector's `x402CatalogCheck.failedScans`.

- **Bazaar.** A small change in the reported count during an independent scan can use the existing single 60-second retry. Restart from the beginning with a 90-second recovery budget. Keep the last complete snapshot when validation fails. A single unstable scan with a valid snapshot under 24 hours old stays in status. Notify on the second failed scan or once the snapshot reaches 24 hours at inspection. Missing evidence, unverifiable failures and chain gaps remain actionable immediately.
- **Virtuals.** Keep dated directory totals when the upstream returns null measurements. Continue checking registrations and launches independently. Only a complete validated walk restores current directory totals. Other API failures, malformed counts and missing archives still alert.
- **ERC-8004.** Recheck exact pairs and show historical differences separately. Missing observations, changed discrepancies or a return of the repaired Elysium shortfall require review. The early reference in `scripts/quality/registry-review.mjs` is read-only. Never add the difference to the published total.

After separate release approval, check the first normal Web Sources run for `x402CatalogCheck` and `virtuals.aggregateStatus` before updating the Worker. Preserve the active scheduler mode, triggers, secrets and receipt store. Verify status and deduplication after a natural callback. No manual collection or test email is needed.

## December 19 · Group email by source incident

The proposed policy `2026-12-19-source-incidents` leaves every individual diagnostic visible in authenticated status. The failed refresh and overdue timestamp of a web section now share one email. The legacy ACP directory serves both registrations and aggregate scans, so the two age thresholds (54 and 72 hours) share a single incident with its initial fallback. Virtuals launches have their own API and alert separately. See the [source review](../audit/verification-20261219/README.md).

A source becomes eligible for another email after its last symptom clears. Missing feeds retain prior issues. The first regular inspection maps already accepted IDs and known affected parts to their corresponding incident keys. Existing pending deliveries retain the original retry payload and key. Provider acceptance, independent workflow failures, address coverage changes, facilitator thresholds and the Monday digest are unchanged.

Run `node --test ops/monitor/*.test.mjs ops/audit/compare-virtuals.test.mjs` locally. For a separately approved release, preserve the live primary scheduler, cron triggers and secrets. Never deploy the checked-in off default to a primary Worker. Verify the policy after a natural callback, along with scheduler mode, receipts and pending mail state. Do not dispatch a job or send a test email for acceptance.

## December 17 · Incident mail and independent source dates

Keep the existing callbacks and 07:17 UTC inspection. Send only new issues or expanded coverage gaps after the first alert. Store resolutions separately in the last 50 entries of `recentResolutions`. A recurrence can alert again. A feed outage cannot resolve the incidents it hides. Known facilitator drops appear once in the Monday daily check, even if callbacks arrive repeatedly. No routine daily reminders or separate all-clear email. The provider retry window is unchanged.

A new individual facilitator incident needs five complete reconciled days. Compare the last two days with the median of the first three. Both must be below 10% of a median of at least 1,000. Keep this reference until volume reaches 50%. Retire the verified November 18 Pieverse spike only. Keep the existing Polygon reference. The overall x402 rule below is unchanged.

Virtuals launches, ACP registrations and ACP totals have independent dates and freshness checks. Keep incomplete scans out of the totals. The official MCP cursor must reach the end. Smithery is a dated historical record with no refresh deadline.

Before a separately approved Worker release, verify and preserve the live schedule mode and triggers. The checked-in default is off. Deploying that default over a primary scheduler would stop automatic collection. After an ordinary inspection, verify the released notification policy in authenticated status and compare the schedule and receipts. Do not trigger collection to test email.

## December 12 · Freshness checks prepared for deployment

The daily check uses the last complete UTC day before both execution and inspection. The existing 06:00 UTC grace period remains in effect. The latest stored date cannot regress silently. A new fetch timestamp alone cannot clear stale ACP v2, ERC-8004 source, Virtuals aggregate or OpenRouter coverage. The extension feed is read from the canonical branch and its declared window is checked independently of event density. Monitor callbacks, delivery settings and spending controls are unchanged.

Run `node ops/audit/replay-freshness.mjs` from the repository root with full Git history. This simulates the 07:17 UTC checks on the historical main branch. It does not send mail or prove delivery. The Worker must be deployed separately. Install the updated Worker before deploying the matching Mini network sampler, which can explicitly report an unavailable uptime value on errors.

## November 7: verified R2 credential rotation

The bucket-scoped producer and independent read-only restore credentials were replaced with new account tokens expiring December 7, 2026, as confirmed in Cloudflare. The Mini verified a write/read with the new producer before installation. The MacBook downloaded the November 6 snapshot with the new read-only credential, verified all 2,061 files, and restored the eight-query November 6 production archive. The read-only credential remains off the Mini. Server-owned expiry dates now match the replacement credentials, with the existing seven-day warning beginning November 30. No schedule, recipient, spending control, or incident state was changed by this rotation.

## October 22: quality gates and incident persistence

The production collector now enables `DUNE_ENFORCE_X402_CONTRACT=1`. Before writing data **or persisting a newly folded baseline**, it rejects missing/invalid coverage metadata, an unexpected reviewed registry version, duplicate/invalid/gapped daily rows, partial days, missing latest complete day relative to the query execution, missing facilitator detail, and detail/day-total mismatches. A rejected candidate leaves both previous files unchanged and fails the workflow, using the existing failure relay. Legacy bootstrap cannot bypass this gate. The daily workflow first runs offline quality/alert regression tests; those tests do not call Dune.

Actual activity declines remain publishable. The monitor freezes the pre-incident activity baseline when two complete days fall below 20% of the preceding seven-day mean (mean at least 1,000). It does **not** normalize a sustained outage by rolling the baseline downward. Two subsequent complete days at least 50% of that frozen baseline clear the incident. A facilitator previously at least 1,000 transactions that falls below 10% stays alarming until it reaches 50% of its saved reference count. Invalid/missing data cannot clear these incidents. These thresholds are investigation triggers, not proof of faulty data; a confirmed permanent activity change needs an explicit reviewed baseline/incident migration. Do not delete the entire monitor state to silence it.

Coverage metadata missing is now itself an alert. The external Coinbase Base reference is checked even when metadata is missing; malformed/unavailable reference responses alert. The main `/stats/x402-daily-transactions` HTML is compared with the complete-day feed after two hours of ISR/cache grace. Verify the canonical URL, the visible count and UTC date in `.stat-lead` and the first count and ISO day in `.stat-answer` independently. Put the daily figure before the weekly figure. The monitor accepts different wording and rejects missing, ambiguous or malformed fields. Page read failures and confirmed value mismatches have separate notification signals. For changes to Stats, replay the rendered HTML against the same snapshot with `inspectX402Page` after the grace period. Check that changing just the date or value triggers an alert. A review date over 30 days old also alerts: automatic address comparison currently covers **Coinbase Base only**, so other facilitators/chains still require source review. Do not claim universal market coverage or zero possible missed anomalies.

The retained real pre-repair daily series in `fixtures/x402-incident-20261022.json` replays to an activity alert on **October 15**, persisting through October 22. This is a retrospective replay using saved counts, not evidence that any historical email was actually sent. Tests also exercise the Worker through a mocked email provider: all jobs successful + missing coverage produces an alert, repeat inspection stays quiet, restored data produces recovery. No synthetic incident was injected into production or sent to the real recipient.

Current monitor version marker: `2026-10-22-quality-v2`. Frequency, recipient, provider and credit controls are unchanged. Normal inspections remain silent. `node ops/monitor/check-local.mjs` only inspects local snapshots; its missing live reference/page alerts indicate those inputs were not fetched, not a verified production outage. For a full check, use the authenticated existing `/daily` operation, which may send a real alert if a real problem is found; `/status` only reads stored results.

October 22 update: daily inspection additionally reads the public x402scan Coinbase Base registry and reports active addresses absent from our reviewed membership. This is a reference comparison, not an exhaustive on-chain discovery service. It never auto-adds addresses or runs SQL. Complete UTC-day counts below 20% of the preceding seven-day mean for two consecutive days, and a previously large facilitator falling below 10% of its prior observed count, trigger investigation notices. Notices distinguish possible real activity changes from coverage failures. Partial collection days are excluded using the metric's execution timestamp. Same-day callback retries retain the same facilitator comparison rather than producing a false recovery.

Status on 2026-09-15: **daily checks and Resend email are enabled**. One labelled test email was accepted at 21:42 UTC and Resend reported Delivered (recipient mail server accepted it; inbox placement is not independently confirmed). GitHub relay activation is tracked below. No paid plan or DNS migration was used.

## User decision

- One scheduled data check per day, not hourly.
- Use the December 17 incident policy. Healthy checks stay quiet.
- Immediate failure callbacks from existing workflows. Successful callbacks re-check active issues and skip checks when all issues are clear.
- Recipient is held in secrets, never committed to this public repository.
- No automatic Dune executions, paid upgrades, data replacements or DNS migration.

## Schedule and scope

The Worker checks at **07:17 UTC daily** (09:17 mainland Spain summer / 08:17 winter). This leaves several hours after the daily Dune job. GitHub checks the Worker's heartbeat at **08:47 UTC daily**; this is a small status request, not a second full data scan. If today’s 07:17 check is still missing after 08:17 UTC, or mail delivery has an error, GitHub uses the mail provider directly to alert independently of Cloudflare.

The Worker compares repository data, apex data and dashboard data, allowing an hour for deployment propagation. All eight Dune sources are monitored, including formerly optional/read-only sources. Query-age thresholds are 54h for daily sources, 120h for registry, 360h for Olas. x402 daily and chain coverage must reach yesterday at check time. Web section age is 54h except Radar/standardsAdoption at 192h (its collector intentionally caches for six days). Tempo is 30h. Last seven x402 days are checked for gaps, duplicates and invalid counts. Cumulative decreases over 2% are reported, not silently accepted as a new baseline.

This is an initial policy, not a claim that every source reports complete data daily. Zero activity vs missing data, approved restatements and new coverage need human review. Mini health, archive freshness, reported R2 coverage, disk space and planned expiry dates are now included in the daily check (see September 19 below). R2 object existence is not independently polled by this monitor; restore drills remain separate. Neither monitor nor fallback email can guarantee notification if both mail provider and execution platforms are unavailable.

## Storage and mail

One SQLite-backed Durable Object serializes state changes. It stores last check, observations, active issues, notification IDs and pending mail. It does not store full source histories or provider credentials.

Secrets in Cloudflare: `MONITOR_TOKEN`, `RESEND_API_KEY`, `ALERT_TO`, `ALERT_FROM`. Matching GitHub secrets: `DATA_MONITOR_TOKEN`, `DATA_MONITOR_RESEND_KEY`, `DATA_MONITOR_ALERT_TO`, `DATA_MONITOR_ALERT_FROM`. GitHub variable `DATA_MONITOR_URL` enables the relay. Workflow code always comes from main, never an untrusted workflow-run branch.

The provider is Resend (free account); its testing sender only permits the account's own email. Such an initial single-recipient pilot must be labelled as a pilot. A verified sender domain is the next step if delivery is poor or recipients expand; do not silently change DNS. A sending-only API key is stored in platform secrets; the local recovery copy is outside the repository with mode 0600.

Mail payload and idempotency key are saved before delivery. A failed request does not mark the alert as sent. An ambiguous request is retried with identical key/body within 24h. Older ambiguous attempts stop automatic delivery pending provider-log review. API acceptance is recorded as `provider-accepted`, **not confirmed inbox delivery**.

## Validation

`node --test ops/monitor/core.test.mjs`

`node ops/monitor/check-local.mjs` (checks checkout snapshots; not a live production fetch)

`wrangler deploy --dry-run --config ops/monitor/wrangler.jsonc`

September 15 verification of the former policy: stale coverage despite fresh timestamps, missing optional source, missing day, cumulative regression, quiet healthy state, new alerts, 24h reminders, one recovery notification, missed workflow and recovered workflow. Local production snapshots pass after correcting Radar's weekly cadence. Worker bundle builds successfully. Cloudflare runtime is verified: unauthorized `/status` returns 401; authenticated real-data check returns 200 with zero issues (2026-09-15 21:24 UTC). The first live check exposed a non-public Tempo URL; it was corrected to the repository’s canonical feed and rechecked. Actual sending and Resend Delivered status are verified for test message `c0c3439f-eeb1-436b-9e55-1b46eaf202a6`. Public health returns 200 with email enabled. Inbox placement and real incident delivery are not yet independently verified. Relay and independent heartbeat were both verified on September 15.

## Activation checklist

1. Restore Wrangler authorization for the intended existing Cloudflare account; no plan upgrade.
2. Finish approved email-provider onboarding and store a sending-only key privately. Confirm recipient and sender restrictions.
3. Deploy with sending disabled; inspect authenticated `/status`, unauthorized access rejection and `/health` (503 until first daily check and mail enabled).
4. Configure secrets, enable sending and POST `/test` with authorization. Check provider delivery status and recipient receipt. Test messages must clearly say they are tests.
5. POST `/daily` once and inspect the real report. Exercise simulated failure/recovery in an isolated test environment, never by corrupting production data.
6. Enable the repository URL and verify a callback plus the independent heartbeat. Record activation, provider, verified delivery and rollback in Obsidian.

## Tuning and pause

Thresholds and source rules live in `core.mjs`; schedules in `wrangler.jsonc` and `.github/workflows/data-monitor.yml`. To pause emails, set `EMAIL_ENABLED=false` and clear the repository URL so the fallback does not interpret an intentional pause as a failure. Keep source collection unchanged. To stop all monitor work, remove its cron and disable the relay workflow. Preserve incident records for review.

## Deployment evidence

Worker: `https://agenteconomy-data-monitor.facto-sync-worker.workers.dev`; version `7b8cb2c8-38f9-4147-ad11-ab48178ca4ba`. Cron `17 7 * * *` is installed. Sending is enabled; health returns 200. GitHub relay and the repository URL are enabled. PR: https://github.com/realdora/agenteconomy/pull/40.

## September 16 incident correction

The first scheduled alert correctly found x402 chains covered only September 14. A manual repair the previous evening was still younger than the collector's 20h cache threshold, so the September 16 run skipped the new complete UTC day. Owned chain refresh now considers UTC-day coverage in addition to execution age; same-day complete caches remain reusable. Existing credit guards and previous-data fallback remain active.

The same alert included HTTP 403 reading GitHub's anonymous Actions API. Later checks succeeded; the original response body/headers were not retained, so its precise cause is unproven. The Worker now checks its authenticated completion-event ledger instead of polling that API. The relay supplies the actual completion timestamp so a late callback cannot make an old run look current. Existing event records migrate using their receipt timestamp. Missing completion evidence after 30h still alerts, explicitly identifying either a missed job or failed callback delivery. New deployments need initial completion records for all four workflows.

Validation: 8 monitor tests, full offline collector suite including fresh-cache/stale-coverage regression and same-day no-extra-execution, Worker bundle and syntax checks. Daily cron frequency is unchanged.

## September 19: Mini and backup monitoring

The existing Mini R2 CLI now calls `ops/mini-reporter.mjs` after success, skip, expiry or failure. It submits one small status summary per UTC day after 06:00, using existing six-hour task wakeups. A changed failure/recovery or newly completed coverage can submit an updated summary; at most three attempts/day. Ordinary successful timestamps and minor disk changes do not cause extra submissions. No new polling job or Dune query is added. Reporting failure never changes backup success. Abrupt termination may leave a local reporter lock; the cloud detects the resulting missing heartbeat, and recovery requires checking the PID before removing that lock.

The Worker still checks once at 07:17 UTC. The preceding day's archive and upload must be present, and the uploaded bundle must report including that archive. Mini heartbeat tolerance is 36 hours; previous-day reports must show Tempo through the day before that. Low disk threshold is 40 GiB. Depending on outage timing, detection can take until the next daily check after the 36-hour allowance (up to about 60 hours); this is a daily pilot, not immediate outage detection. The existing website monitor remains separate.

Expiry reminders use server-owned dates and survive Mini going offline: Dune archive reads stop September 24 (three-day advance warning), Mini/R2 pilot ends September 29 (three-day warning), and R2 credential expiry is October 15 (seven-day warning). Alerts continue after expiry until an explicit configuration change resolves them. Updating these dates requires a real renewal/extension decision, never an automatic paid upgrade.

Authentication: `MINI_MONITOR_TOKEN` accepts POST `/mini` only. Its private Mini file is `~/.config/agenteconomy-data-pilot/mini-monitor.json` mode 0600. It cannot access state, trigger mail, or submit GitHub events. The admin token is not copied to Mini. Strict schema, 4 KiB body limit, timestamp checks and older-report rejection protect ingestion. No raw errors, credentials, SQL, business rows, or filesystem paths are transmitted.

Heartbeat ingestion never sends mail or fetches website data. GitHub callbacks preserve existing Mini issues without rechecking them. The daily check computes Mini issues and uses the incident policy and existing recipient. Authenticated admin GET `/mini-check` provides a read-only diagnostic preview without changing incident state or sending mail. `MINI_MONITOR_ENABLED=true` activates the daily evaluator; preview does not prove cron ran.

Source of truth for delivery on Mini: `mini-monitor-health.json` (`externalAlertsConfigured`, lastSentAt, status). Older collector/backup files retain legacy `externalAlertsConfigured:false` placeholders; those fields are not consulted by this integration. R2 reports reflect successful upload receipts, not an independent cloud-side object read. A deleted remote object needs a restore drill or future independent R2 check. The restore-only R2 credential is still a separate pending task.

Tests: `node --test ops/monitor/core.test.mjs ops/monitor/mini.test.mjs ops/monitor/worker.test.mjs`. Fault injection is isolated from production and never sends synthetic incident email. Rollback: disable MINI_MONITOR_ENABLED, remove its existing `mini.*` incident state through a reviewed migration if needed, and restore Mini's saved pre-hook r2-daily.mjs/backup.mjs. Do not erase whole monitor state or rotate unrelated tokens.

### Mini network resource sampling (2026-11-09)

`network-health-runner.py` collects locally once per minute via `network-health.plist`,
then passes a snapshot to `network-health.mjs` for validation and recording.
Install both files under the Mini pilot's `ops/` directory; the plist records
that existing pilot path. It reads netstat, sysctl, OS version and uptime only.
It never changes kernel settings, kills a process, reboots, or calls a remote API.
`network-health.json` holds the latest summary; `network-history.jsonl` retains
at most 1,440 samples with TCP states and process ownership, without IP addresses.
25% use of the ephemeral-port range is warning; 50% is critical. Counts are unique
local ports per source address, using the highest count, not raw socket totals.

The existing daily Mini reporter includes a bounded network summary. Alerts
follow the daily inspection schedule and incident policy. Local sampling
is per minute; email delivery is not per minute. The reporter marks stale samples
and recent port pressure; process details remain on the Mini. macOS 26.0–26.3
hosts warn at 40 days uptime because of the TCP timer wrap defect. Upgrade to a
release containing the fix; these warnings do not repair the kernel.

Incident evidence: Mini ran macOS 26.3 / xnu-12377.81.4, uptime about 53 days,
16,204 TIME_WAIT sockets and `Can't assign requested address` while gateway ping
succeeded. Reboot cleared the exhaustion. Apple's 26.4 distribution uses
xnu-12377.101.15, whose `calculate_tcp_clock` uses wrap-safe comparison:
https://github.com/apple-oss-distributions/xnu/blob/xnu-12377.101.15/bsd/netinet/tcp_subr.c#L3682
https://github.com/apple-oss-distributions/distribution-macOS/blob/macos-264/release.json
This strongly matches the incident; the pre-reboot kernel clock itself was not
captured. Application polling safeguards reduce amplification but cannot fix it.

On the observed macOS 27.2 host, netstat launched within Node returned empty output,
while the same command from the system Python collector returned TCP rows. The
launch agent now starts the Python collector directly. Empty or failed collection
still records an error; it never becomes a false healthy/zero-port sample.

PayAI public address observation was restored on 2026-11-10 without a trial expiry. The existing six-hour LaunchAgent checks once per UTC day, retaining bounded requests and original observations. Mini heartbeats include only observation status and timestamp; the existing daily monitor flags missing, failed, or older-than-36-hour observations. No registry changes or paid queries are automated.

## Archive content checks · December 12, 2026

Roll out the Worker first. It accepts both the original v1 heartbeat and the optional archive.contents field. Then install the separately reviewed Mini coverage patch and the matching ops/mini-reporter.mjs. A v2 Worker rejects the new field. Do not send a test heartbeat to production. After the next normal upload, inspect the stored heartbeat and read-only GET /mini-check. Confirm the extension file independently in the next restored R2 snapshot. To roll back, restore the original reporter before reverting the Worker.

The reporter reads the local daily manifest, verifies the length and SHA-256 of archived data.json and coverage-extensions.json when present, and compares the x402 execution with the preceding calendar day's manifest. It transmits only two UTC dates and two flags. A missing predecessor makes the comparison unavailable. A missing extension, unreadable content, repeated execution, or last complete x402 date more than two days behind the archive date triggers an issue. A current archive can precede the daily publisher. A repeat is a reason to compare schedules, not proof that the upstream query failed. Local integrity checks do not verify remote object availability. The reporter never submits queries, uploads business data or changes backup success.

### PayAI Solana mainnet fee payers, v4

The v4 Worker checks the public PayAI supported response against the reviewed daily SQL for the published registry version. It reads only explicit mainnet fee payers from the v1 network name and the v2 network identifier. Devnet entries and wildcard signers do not establish mainnet coverage. Keep the version bindings in coverage.mjs in sync with generated SQL and run node --test ops/monitor/payai.test.mjs after changing membership.

The reference check reports missing or malformed data and keeps the previous valid list through outages. A missing daily address creates a separate coverage issue. An unknown daily version requires review. This adds one public GET per actual feed inspection, leaves cron and delivery policy unchanged and never changes the address list. Cloudflare routed 100% of traffic to version `355de124-6b6a-4127-8883-262110de79e9` on 2026-12-12 at 16:54 UTC. The bundle was built from `9c2a46c`. The previous version was `6039e864-7f78-4b5f-9a88-3101b8c4d08d`. The read-only post-deploy health check passed. The stored monitorVersion reflects the most recent inspection and is only updated on a subsequent run. No manual daily check or test email was sent.

## Dune scheduling and independent delivery checks

The live mode is a deployment setting. The checked-in Worker defaults to
`DUNE_RECOVERY=off`. A local build, a Git commit and a Worker deployment are
different operations. The 2026-12-15 production baseline has a GitHub schedule
and the 06:17 UTC guard in `observe`. Keep that override until cutover approval.

| Mode | UTC | Behavior |
| --- | --- | --- |
| off | — | No collection trigger |
| observe | 06:17 | Inspect the original GitHub schedule with GETs only |
| active | 06:17 | Legacy missing-trigger recovery, original definition only |
| primary-observe | 03:17 | Rehearse the Cloudflare trigger against either reviewed definition, GETs only |
| primary | 03:17 | Dispatch the reviewed, schedule-free GitHub job for the current UTC day |

The 07:17 UTC check is independent of every mode. Cloudflare schedules a single
GitHub job. Only the GitHub collector has Dune credentials. Its existing
concurrency group, query receipts, spending limits, publication and downstream
Dashboard build stay in force. Weekly sources keep their cadence.

### Safety and diagnostics

* The scheduler reads the canonical feed, the workflow definition, recent
  workflow runs and the shared receipt ledger. A changed definition, incomplete
  evidence, pending job, previous failure, partial update, existing receipt or
  unresolved earlier execution stops dispatch. The primary rejects any workflow
  still carrying the native cron. Review Git blob hashes after workflow edits.
* The dedicated Durable Object records the intent before the only outbound
  POST. The ledger, the schedule decision and the email state are separate.
  A duplicate tick, delayed event (30 minutes or more), mode change after a
  decision, timed-out POST or ambiguous response cannot trigger another try.
  The public Worker exposes no dispatch endpoint. Do not clear an intent.
* A primary request carries only the main ref and `scheduled_day`. After
  GitHub acquires its concurrency slot, the runner rechecks the UTC window
  (03:17 to before 05:17), workflow identity, first attempt, checkout and fresh
  ledger before it can read Dune. Manual runs leave the date blank and retain
  the ordinary shared receipts and budget guardrails. Never retry an uncertain
  charge. Reconcile against [execution receipts](DUNE-RECEIPTS.md) first.
* The 07:17 check verifies the day's schedule record, matching completion
  callback when dispatched, daily and chain coverage, both published feeds and
  the x402 article. Check authenticated `/status` for `recovery.failure` and
  the event IDs. Missing or failed evidence does not establish a missed run.
  The normal failure relay and the separate GitHub 08:47 heartbeat remain.
  Alerts use existing Resend settings and idempotency keys. New issues notify
  once. Only ongoing facilitator activity issues receive a weekly digest.
  No action from a notification can spend credits.

### Cutover and rollback

1. Obtain cutover approval. Confirm the live mode, schedule capacity, GitHub
   main head, pending runs and receipt state. Preserve the existing Worker
   bindings, secrets and deployment overrides. The scheduler needs a dedicated
   `DUNE_RECOVERY_GITHUB_TOKEN` restricted to realdora/agenteconomy with Contents
   read and Actions write for dispatch. Public read-only rehearsal does not
   require a token. Never copy a personal CLI, deploy or Dune key to the Worker.
2. Stage the Worker in `primary-observe` with the GitHub cron intact. Check
   the 03:17 decision and 07:17 report. Check the actual trigger settings and
   authentication before removing the native schedule. Do not send a paid test.
3. Switch between collection days, after a verified successful run, leaving
   time for propagation. Land the separate dispatch-only workflow change on
   main and verify its blob hash against `primaryWorkflow`. Activate `primary`
   before the next UTC day. The old and new clocks share the same daily decision.
4. Verify one dispatch, one receipt per due key, real billed usage, the data
   commit, both site feeds, Dashboard and both completion events. The next real cycle
   confirms live delivery.
5. For rollback, stop new dispatches with `primary-observe`, reconcile queued
   work and charges, then restore the preceding GitHub workflow and `observe`
   override. Verify its reviewed hash and cron. Preserve all receipts and remove
   unused dispatch access. A manual catch-up requires its own duplicate check.

Offline checks from the repository root

```sh
node --test ops/monitor/*.test.mjs scripts/test/refresh-policy.test.mjs
npm test
```
