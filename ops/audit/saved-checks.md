# Saved-data checks

These checks never submit queries, replace a feed, backfill history or dispatch a collection.

- After a successful main or extension job, **Review saved Dune executions** compares the eight published query records with the existing monitor ledger. It reports duplicate daily receipts, mismatched IDs or costs, holds and recorded overruns. A newer receipt awaiting publication appears separately. The two extension records have local checks only. Neither source is an invoice. Run the review manually to recheck the same stored evidence.
- **Update Web Sources** compares Virtuals daily JOB increments and tracked ACP completions for the last 7 and 28 common days after saving the snapshot. A missing day is incomplete. A disagreement, even one offset by another day, remains visible in the summary.
- **Update Dashboard** follows both web and Dune jobs. The scheduled build remains available. When its Bazaar snapshot matches the live Dashboard, a stale mirror can invalidate only the website tag `ae-web-sources`. The existing independent publication monitor continues to handle incidents.
- **Check agentic commerce announcements** checks the fixed publisher list on Monday UTC and retries failed pages on Tuesday. Its state and editorial candidates are in `ops/commerce-watch.json`. No candidate updates an adoption metric automatically.
- The standalone `impactSql` helper in `scripts/dune/owned/scope-impact.mjs` generates bounded comparisons for proposed changes. Its tests use in-memory fixtures. It has no connection to live queries.

## Independent collection

Run `node ops/audit/compare-saved.mjs /path/to/private-aggregates.json YYYY-MM-DD YYYY-MM-DD` against an existing private export. Use UTC days inclusive. Keep exports and credentials outside the checkout. The tests illustrate the input shape. The export is keyed by `days[day]` with the trial's `core` review, `erc[chain]` registration groups, optional `reports.payments.projects` and optional Solana controls. Only use same-day files with matching internal dates. Each registration group is an array of contract, source, registrations and distinct owners.

The comparison separates by-chain counts, project counts, the Solana control and registration groups. X Layer registrations are reported outside the existing scope. Missing samples and missing reference rows remain open. A discrepancy exits nonzero. A clean exit alone cannot approve a migration. Check each status, coverage, USD amounts, the complete history, recovery behavior and permission to use each source before changing any production input.
