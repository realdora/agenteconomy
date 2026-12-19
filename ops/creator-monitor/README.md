# Creator destination checks

The [workflow](../../.github/workflows/creator-monitor.yml) is separate from the data and release workflows. It runs on a GitHub-hosted macOS machine with Chrome and Swift. The schedule requests Mondays at 10:00 Europe/Madrid. The owner's computer is not needed once the cloud check is active. The schedule is a weekly sample and cannot guarantee continuous protection.

## What is checked

- On both the website and Dashboard, open What’s new. The first action must open the support dialog on the same page without a new tab.
- On each site, choose five USDC routes, five USDT routes and Wallet. Check labels, visible text, copy output and the decoded QR against SHA-256 fingerprints of the owner's approved list. No transaction, wallet extension or system clipboard is involved.
- Keep `dashboard/assets/creator.js` byte-identical to the reviewed website `public/edition/creator.js`. When destinations change, verify the owner’s list independently, then update both integrity pins in `dashboard/ui.mjs` and the website’s `app/layout.tsx` before shipping both copies.
- Use only a fixed incident code for the handoff to a clean Linux job. It uses the existing DATA_MONITOR_RESEND_KEY, DATA_MONITOR_ALERT_FROM and DATA_MONITOR_ALERT_TO secrets. Only this notification step receives them. No screenshots, page contents, QR payloads or recipient details go into the 30-day status artifact.

If a site cannot be checked, try once more. Send mail on a new issue, including an incomplete check. Repeated identical incidents remain failed in Actions with no additional application email. A healthy check resets the incident. If the previous result is unavailable, favor another warning over silence. GitHub notification preferences are separate. A failed delivery leaves no success record. A GitHub outage can also prevent the monitor itself from running.

## Cutover and rollback

1. Keep CREATOR_MONITOR_ENABLED unset. Ship the approved website and Dashboard, and make the workflow available on main. Keep the existing check in place.
2. As the repository owner, manually run **Check creator destinations** on main. Manual runs do not have a notification job. Inspect the result immediately after release. A skip is not a pass.
3. After successful verification set the repository variable CREATOR_MONITOR_ENABLED to 1. Confirm the next scheduled probe, report and status artifact. Retire the local schedule only after a successful handoff. No change to collector jobs, repository write permissions or data budgets is necessary.
4. To roll back, restore the local schedule first, then unset the variable. If an address is suspect, disable the public entry and compare the affected release with the owner's independently held list. Do not copy new fingerprints from a served page.

The baseline and the workflow are in the same repository. They can detect a changed website but cannot independently attest to an attacker-controlled repository. Review changes to both against the separate owner record. Never store private keys or seed phrases here.

Run `node --test ops/creator-monitor/monitor.test.mjs` for offline tests. Browser checks require the locked driver in this directory. The production probe is for the published sites only.
