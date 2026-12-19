# Assistant usage report

This is a private report. No collection job, email schedule or public dashboard route is required. Keep generated reports outside the repository and public builds.

## Inspect offline

From the repository root, run `node ops/assistant-usage/report.mjs --demo > /tmp/ae-usage-demo.html` to create a self-contained example. Run `node --test ops/assistant-usage/usage.test.mjs` to test the counter and reporting rules. The example uses simulated data only.

The two measures have different denominators. A GA4 copy event captures a successful clipboard write on the setup page. A tool call counts one validated MCP callback invocation, including errors and repeat calls. Discovery and malformed input are excluded. Copying, connecting, calling and citing are different actions. Tagged URLs can be shared or stripped. Unknown includes general MCP clients and untagged Registry traffic. Never infer unique users, conversion or citations from these figures.

## Activation after approval

1. Confirm production URLs, usage limits and privacy wording. Check the existing GA4 property for event dimensions `ae_channel` and `action` and the Asia/Shanghai time zone. The site tracks `ai_connect` with `copy_url` on its production hostname independently of the Worker.
2. Keep the Worker and dataset isolated from the collection scheduler and distribution counters. Check that the Worker hostname matches the site sink and that access to its write route is restricted as intended. Configure a dedicated random `AE_MCP_COUNTS_KEY` in the Worker secret store and the site's server-side production environment. Use 32–128 URL-safe characters. Never put it in a report or client-side code.
3. Deploy the named Worker only after approval. Verify unauthorized requests fail and the allowlists match the website's nine tools. Enable the production site flag `AE_MCP_COUNTS_ENABLED=1` only after verification. Its default is off. The Worker stores channel, tool, outcome and event weight with a timestamp. It discards request content. The site does not retry failed writes, so missing events are possible.
4. Use read-only credentials in a private environment. `GOOGLE_APPLICATION_CREDENTIALS` points to the GA reader. Set `AE_CF_ACCOUNT_ID` and `AE_CF_ANALYTICS_READ_TOKEN` for Analytics Engine. Run `node ops/assistant-usage/report.mjs --live > /tmp/ae-usage.html` or append an end date in YYYY-MM-DD format before redirection. Confirm both data sources are available. An unavailable source produces an incomplete report with exit code 1. No demo figures are inserted into a live report.
5. Check the last 7 and 28 completed Shanghai calendar days against the data sources. Sampled Cloudflare counts are weighted estimates. [Analytics Engine retention](https://developers.cloudflare.com/analytics/analytics-engine/limits/) is three months. Site analytics may be blocked or delayed.

To stop MCP counts, remove the site enable flag and apply that configuration. Disable or revoke the dedicated write secret if necessary. To stop copy events separately, revert the site event instrumentation. Do not change data collection, Dune settings or existing analytics credentials.
