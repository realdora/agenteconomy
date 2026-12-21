# Creator destination checks

The [workflow](../../.github/workflows/creator-monitor.yml) requests one check every Monday at 10:00 Europe/Madrid. GitHub provides a fresh Ubuntu 24.04 runner for each job. The schedule is independent of the data and release workflows. It requires no personal computer. GitHub can delay scheduled jobs. Weekly checks cannot detect changes between runs.

## What is checked

- On both the website and Dashboard, open What’s new. The first action must open the support dialog on the same page without a new tab.
- On each site, choose five USDC routes, five USDT routes and Wallet. Check labels, visible text, copy output and the decoded QR against SHA-256 fingerprints of the owner's approved list. No transaction, wallet extension or system clipboard is involved.
- Chrome runs with its sandbox enabled. The probe checks each QR in memory as soon as the card opens. The reader loads its WebAssembly file locally from the locked npm package. Zero, multiple or mismatched QR payloads are incidents.
- Keep `dashboard/assets/creator.js` byte-identical to the reviewed website `public/edition/creator.js`. When destinations change, verify the owner’s list independently, then update both integrity pins in `dashboard/ui.mjs` and the website’s `app/layout.tsx` before shipping both copies.
- Use only a fixed incident code for the handoff to a clean Linux job. It uses the existing DATA_MONITOR_RESEND_KEY, DATA_MONITOR_ALERT_FROM and DATA_MONITOR_ALERT_TO secrets. Only this notification step receives them. No screenshots, page contents, QR payloads or recipient details go into the 30-day status artifact.

## Scheduled results

| First result | Next action |
| --- | --- |
| All 22 routes pass | Record a healthy check and reset the previous incident. |
| Address, copy, QR, locked card, option or entry mismatch | Stop at the first discrepancy and immediately notify for a new incident. |
| No job output, runner failure or temporary unavailability | Request one new Ubuntu runner. Once assigned, wait 60 seconds and recheck both sites. |

The retry is a separate job so it can run even if the first machine was never assigned. The first job can fail without failing a recovered run. The verdict requires an explicit `ok`. A successful retry sends no mail. A mismatch on retry goes directly to the incident handler. Two incomplete attempts produce an interrupted-check alert. Cancelling the entire workflow stops retries.

Repeated identical incidents remain failed in Actions with no additional application email. If the previous result is unavailable, favor another warning over silence. GitHub's own failure emails are separate. A failed delivery leaves no success record. An outage that prevents the workflow or its notification job from running can still prevent an alert.

## Cutover and rollback

1. Keep the existing weekly switch `CREATOR_MONITOR_ENABLED=1` unchanged during migration. The old workflow remains in force until the change reaches main.
2. After release, the repository owner can run **Check creator destinations** manually on main. Verify that the probe or retry checked both sites and that `manual-result` passed. A skipped probe is never proof of a healthy site. Manual checks cannot send mail or update scheduled incident history.
3. Check the next scheduled run for the final verdict and the `creator-status` artifact. Do not dispatch a data collection to test this workflow.
4. To roll back the Linux migration, revert only the monitor change after approval. Keep the weekly switch and other workflows intact. If an address looks wrong, compare against the owner's original list and review the release before changing any fingerprints. Never derive new fingerprints from a served page.

The baseline and the workflow are in the same repository. They can detect a changed website but cannot independently attest to an attacker-controlled repository. Review changes to both against the separate owner record. Never store private keys or seed phrases here.

For local checks, use Node 24 in `ops/creator-monitor`. Run `npm ci --ignore-scripts --no-audit --no-fund` then `npm test`. The tests evaluate the workflow conditions, decode synthetic QR images and simulate email delivery. The browser job omits development dependencies. The notification job installs no packages. The separate `node probe.mjs` command requires Chrome and reads both published sites once.
