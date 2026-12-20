# Monthly share review

The separate review workflow reads the frozen dashboard catalog, the reviewed disclosures and the website's share renderer. It never calls a collector or publishes a card. It uses Node 24, the checked-in website lockfile and the existing owner mail configuration. The only persisted artifacts contain the delivery key. Do not upload the email body, recipient, or PNG as public artifacts.

The website renderer must be available on `v4-nextjs-redesign` before enabling the scheduled workflow on `main`. The specific trial branch uses a pinned website commit and the November 2026 sample. Production skips approved month and revision pairs with the matching source commit. The UTC checks on the 9th, 11th, 15th, 21st, 28th and following 5th cover one edition window. Later revisions get a new key. Check older corrections manually.

1. For a missed schedule, dispatch this workflow on main. The job checks both the saved edition and the delivery history before sending. Do not run Update Dune Data for this purpose.
2. A claim without a sent receipt blocks automatic retries. Check Resend delivery history against the month and revision. If delivery is confirmed, leave the claim in place. If no email was accepted, an operator can remove just that failed claim after verification, fix the failure and dispatch again. Never clear a sent receipt to test the workflow.
3. Review the PNG, the official disclosure, its measurement period and limitations, and the draft text. A shortfall in comparable data yields an editorial notice without a trend. A missing or unsuitable third metric leaves a two-column draft. Verify any short label or long social copy before publication.
4. Approval is manual in Codex. For publication, record the selected source and exact card text in the website's `content/report-spotlights.json`, keyed by month and revision. Review the website change in Preview. No email, click, dispatch or workflow completion can merge the change.

Use `node --test ops/monthly-review/review.test.mjs` to test delivery with stubs. The website CLI accepts the catalog, disclosures, month and a private output directory. Running it locally has no email side effects.
