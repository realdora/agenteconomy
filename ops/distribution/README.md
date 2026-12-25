# Chart and report distribution

This directory contains a standalone image Worker and an operator-only report. Neither runs in the data refresh or deploy workflows. The Worker needs no access to Dune, storage credentials, the contact form or notifications.

## What each signal means

| Signal | Measured action | Limits |
| --- | --- | --- |
| `chart_embed` | `open`, `copy_live`, `copy_fixed`, `download_svg` | Copy requires a successful clipboard response. Saving a file records the click. |
| `chart_snapshot` | `open`, `download_png`, `copy_image`, `copy_link`, `native`, `native_file` | A resolved system dialog cannot confirm publication. File-only sharing has no attributed destination. |
| `citation_copy` | `copy_citation` on charts, reports and articles | Manually selecting text is invisible. Citation URLs remain canonical. |
| `report_share` | `open`, `copy_link`, `copy_post`, `download`, `native`, `x_intent`, `linkedin_intent` | Social buttons record an intent. |
| `ae_chart_loads` | Successful SVG responses for newly issued live HTML | Distinct referring hosts are leads for editorial review. Refreshes, caching, proxying, bots and missing or forged referrers limit precision. |
| `share_landing` | Entry from a valid tagged chart or monthly report link | A copied link can travel across platforms. The channel describes the link generator. |
| `open_dashboard` | Click through on a tagged report page | This measures a click. A tagged chart link already arrives on the Dashboard. |

The two sites send bounded event parameters to their shared GA4 property. Existing analytics opt-out applies. No individual tracking keys are added to shared links. Chart links point to the source chart with its default controls. A fixed HTML image or downloaded file preserves the chosen filters. The old `/assets` URLs continue to work. A self-contained image has no ongoing load signal. Its surrounding link can still send a reader to the chart.

## Activation order

1. Confirm the shared GA4 property and register event-scoped custom dimensions for `action`, `ae_content` and `ae_channel` if missing. The reader discovers them using metadata. Historical events may lack these fields.
2. Check the Cloudflare account, workers.dev subdomain, binding, plan and available quota. Deploy only the independent Worker defined in this directory after operator approval. Set no routes on the site or the data Workers. Verify that the actual hostname matches `dashboard/distribution.mjs` **before** shipping the Dashboard. A domain change requires updating the issuer, Worker self-exclusion and paired tests together.
3. Confirm an existing asset returns a valid SVG to a HEAD and a GET through the new endpoint. Use the reserved publisher host `ae-qa.example.org` in the test browser (excluded from the report) to check that one live image creates one data point. Verify fixed embeds, first-party previews and HEAD requests are excluded. Check Analytics Engine SQL access separately. GA4 access is independent.
4. Verify both previews. Previews intentionally issue links to their own assets and skip the additional events. Run the intercepted browser test on paired builds for production-only behavior. Release both branches only after the standalone origin is healthy. Retain the origin for the lifetime of issued HTML even if reverting the site.
5. Spot-check a tagged landing and a monthly report click. Record activation time. Treat partial windows accordingly. Never infer a publication count from a view or click.

The Worker allows known filenames under `/embed/`, fetches the matching public Dashboard asset and writes only the chart key, source category, normalized hostname and a count. The analytics record omits paths, IPs, cookies and user agents. Missing referrers on image requests are counted separately. Direct navigation, local hosts, first-party referrals, common crawlers, prefetches, failed responses and range requests are excluded. An unavailable analytics binding leaves the image response intact. If measurement needs to stop, keep serving the existing URLs and disable writes first.

## Read the private report

Use Node.js 22 or later. Set `GOOGLE_APPLICATION_CREDENTIALS` to an existing service account file with read access to GA4. Set `AE_CF_ACCOUNT_ID` and `AE_CF_ANALYTICS_READ_TOKEN` for account analytics read access to the dataset. Keep credentials and generated reports outside the repository. No write permission or scheduled job is required.

```sh
node ops/distribution/report.mjs 7
node ops/distribution/report.mjs 28 2026-12-14
```

The optional end date is inclusive. The default is yesterday in the GA property time zone, Asia/Shanghai. Both sources use those calendar days. GA4 calculates unique users over the requested period. Row counts overlap. Analytics Engine loads are weighted by the sample interval. The report flags incomplete sources and truncation. An exit code of 1 indicates that neither source could be read. The CLI writes Markdown to stdout and sends no email.

### US Direct traffic

The same private report now includes GA4 traffic on both production hosts with country US, session source `(direct)` and session medium `(none)`. It requests the original totals, a suspected automation cohort and the remaining traffic separately. The December 2026 cohort covers Chrome 146.0.7680.177 or 152.0.7977.13 on Windows, plus Linux at 1280×1280. Review these patterns as browser versions change. They cannot establish that a visitor is a bot or a person.

Each row counts unique users over the full interval. A person using two devices can appear in both groups. The final column includes users who scrolled or took an action, counted once. Empty event results are zero. Suppressed, sampled or unavailable figures are marked unknown. This is query-time segmentation only. No GA4 filters, tracking changes, access rules, public data, scheduled jobs or emails are involved.

## Local verification

After preparing the usual local feeds, run the following from the repository root.

```sh
node dashboard/build.mjs
node dashboard/verify.mjs
node --test dashboard/*.test.mjs ops/distribution/*.test.mjs
(cd ops/distribution && wrangler deploy --dry-run)
```

Run the paired test in the website branch as described in its README. If a chart ID, metric or date range changes, update the Worker allowlist before releasing the corresponding embed. The unit test checks the generated asset inventory after a build.
