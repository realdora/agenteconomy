# Search visibility review

Three follow-ups after the 2026-12-20 sitemap submission run on Dec 27, Jan 3 and Jan 17 at 16:37 UTC. The script checks the exact date in Pacific time. It ignores other years. Retire the schedule after the campaign. A manual main-branch run checks the integration without sending mail. No push, pull request, data collector or Dune trigger is involved.

## Before enabling

1. Give a dedicated service account restricted access to the Search Console domain property for agenteconomy.to. Confirm that the property lists it as a restricted user. Leave the existing search and analytics accounts untouched.
2. Use a dedicated Google workload identity pool for the GitHub OIDC issuer https://token.actions.githubusercontent.com. Map google.subject to assertion.sub and attribute.repository_id to assertion.repository_id. Require all of the following in the Google provider condition.

```
assertion.repository_owner_id == '88759352' &&
assertion.repository_id == '1201343365' &&
assertion.repository == 'realdora/agenteconomy' &&
assertion.ref == 'refs/heads/main' &&
assertion.workflow_ref == 'realdora/agenteconomy/.github/workflows/search-review.yml@refs/heads/main' &&
assertion.event_name in ['schedule','workflow_dispatch']
```

3. Grant roles/iam.workloadIdentityUser on that service account only to the pool principal set for attribute.repository_id/1201343365. No project roles or service account keys are needed. Configure the full provider resource name and the account email as GitHub variables SEARCH_REVIEW_PROVIDER and SEARCH_REVIEW_ACCOUNT. Access tokens request only webmasters.readonly and expire after 15 minutes.
4. Confirm the three existing DATA_MONITOR mail settings point at the owner. After deployment, run workflow_dispatch on main. Verify success before treating the integration as active. A failed manual check sends no mail. The workflow never writes search results to the repository, logs or public artifacts.

## Interpreting a review

The report checks every distinct public sitemap URL, including the two indexing requests and the research page. More than 150 URLs or an unexpected host requires a deliberate review. It reports the last day with finalized search traffic. The comparison uses the same weekdays and number of days before submission. It excludes submission day and partial days. Checkpoints label the elapsed time, not the number of available traffic days. Site totals are requested separately from page counts. Missing observations remain unavailable.

A non-success API response, an overly privileged account or a missing mail receipt fails the job. Inspect the Actions result and provider status before deciding whether another attempt is appropriate. Delivery uses one idempotency key per checkpoint. This job does not request indexing or submit sitemaps.
