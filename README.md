# AgentEconomy

Independent data and research on how AI agents find services, do work and make payments.

[Website](https://agenteconomy.to) · [Dashboard](https://dashboard.agenteconomy.to) · [Research](https://agenteconomy.to/stats) · [Monthly reports](https://agenteconomy.to/reports)

## Coverage

- [Agentic commerce](https://agenteconomy.to/agentic-commerce) pairs dated company disclosures with weekly web scans. A detected standard, a referral and a payment each measure different things.
- [Service directories and developer activity](https://agenteconomy.to/stats) include MCP servers, x402 providers, package downloads and model usage.
- The [on-chain index](https://agenteconomy.to/stats/how-big-is-the-agent-economy) counts events across seven series. These can overlap. They do not measure total spending.

### Tracked protocols

| Protocol | What it is | Headline metric |
| --- | --- | --- |
| x402 | HTTP 402 payment standard for agents | transactions |
| ERC-8004 | Trust layer / registry for AI agents | agents registered |
| Virtuals ACP | Agent Commerce Protocol | memos |
| Olas | Autonomous agent network | transactions |
| Tempo MPP | Machine Payments Protocol | events |
| Masumi | Cardano escrow contracts | transactions |
| Base agentic | Agent-related contracts on Base | transactions |

## Data API (no key, no signup)

Each source has its own reporting schedule. Use the observation dates inside each feed.

- **`/data.json`** on-chain feed (measured). Keys: `x402`, `olas`, `virtualsAcp`, `erc8004Registry`, `baseAgentic`, `tempoMpp`, `sources`, `updatedAt`.
- **`/web-sources.json`** covers web scans, model usage, software downloads, directories, markets and supplementary network sources.
- **`/commerce-disclosures.json`** contains reviewed public announcements with the original URL, publication date, reporting period and limits.
- **`/coverage-extensions.json`** covers registration sources and Virtuals ACP V2 jobs.
- **`/tempo-data.json`** details Tempo channel events. These overlap the events in `data.json`.
- **`/monthly-reports.json`** preserves frozen editions with revisions, source dates and observations.

```bash
curl https://agenteconomy.to/data.json
curl https://agenteconomy.to/web-sources.json
```

## Agent-native access

The site is built to be read by machines as much as by people.

- **`/openapi.json`** OpenAPI 3.1 reference for the six public JSON feeds.
- **`/llms.txt`** the agent index. Start here.
- **`/api/mcp`** Model Context Protocol server. Streamable HTTP, read-only, stateless, no auth. Point an MCP client at it.
  - Start with `list_feeds` or `get_statistic` without arguments. Try `get_statistic` with `{"slug":"x402-transactions"}` to see an answer, date and references.
  - Use `get_monthly_report` for frozen editions and `get_coverage` for jobs and registration sources.
  - Use `list_protocols`, `get_protocol`, `get_off_chain`, `get_commerce_disclosures` and `get_data_freshness` for raw series and scope. Check the observation date before citing a figure.
- **JSON-LD** the data catalog on `/data` describes each feed separately.

```
MCP endpoint  https://agenteconomy.to/api/mcp
```

### Search and API access

Link readers to [the data guide](https://agenteconomy.to/data#mcp). Keep connection URLs as copyable text.
Googlebot and Bingbot skip the MCP transports (`/api/mcp`, `/api/sse`, `/api/message`) and the
submission endpoint (`/api/sources`), including query strings. The sitemap lists public pages.
The six feeds, OpenAPI, `llms.txt`, and platform verification paths remain crawlable.

These are crawler preferences. They do not change HTTP access. A GET to the stateless MCP
endpoint returns 405 by design. Check a connection with the SDK before treating it as an outage.
Run `node --test scripts/robots.test.mjs` and `node scripts/check-mcp.mjs http://127.0.0.1:5174`
against a local build. After release, check the deployed `/robots.txt` and inspect the exact
URL in Search Console. A previously discovered endpoint may still appear as excluded.

## Methodology

On-chain metrics are built from public chain activity: pull public data, decode and normalize events, aggregate comparable metrics, publish `data.json`. Source metadata is exposed in the feed. The project rule is simple: every headline number traces to a feed, and nothing is fabricated. See [agenteconomy.to/methodology](https://agenteconomy.to/methodology).

## Stack

Next.js 16 (App Router, React Server Components) with React 19 and Tailwind. Pages render on the server with self-hosted fonts. For a paired Preview, stage all six JSON files listed in `next.config.mjs` from the same dashboard build. Keep those snapshots out of production and Git.

## Development

```bash
npm install
npm run build
npm run start        # http://127.0.0.1:5174
# or, for a dev server:
npm run dev
```

## Links

- Site: https://agenteconomy.to
- Dashboard: https://dashboard.agenteconomy.to
- Methodology: https://agenteconomy.to/methodology
- Data (human-readable schema): https://agenteconomy.to/data

See [CHANGELOG.md](./CHANGELOG.md) for recent updates.

### Measuring public feed requests

Open Vercel Observability → CDN Requests → Production → Routes and filter for
`/api/feeds/`. Each of the five public JSON URLs rewrites to a distinct handler.
The external URLs, upstream snapshots, ETags, CORS and cache policy stay the
same. Check the deployed route labels before comparing counts. A historical
`/api/feeds/[file]` aggregate cannot be split retrospectively. Paired previews
serve staged snapshots and cannot validate this view.

Report the time window, project, route, request count and cache percentage.
Treat a missing route as unknown. Do not combine these counts with Dashboard
traffic, which includes upstream reads. The totals can include HEAD, conditional
reads, bots, site checks and errors. They cannot establish successful external
downloads, distinct users or which fields a local jq command selected.

### Share and citation measurement

Report links use `ae_report` with the report month and one of five channel labels. The original citation, canonical URL and PNG stay clean. The site records a share panel opening separately from successful clipboard calls, download clicks, native sharing and platform intents. Only a matching tagged report page can add channel information to a Dashboard click. Server-rendered metadata, data acquisition and refresh schedules are unchanged.

Before release, follow the activation checklist in `ops/distribution/README.md` on the Dashboard branch. It covers the shared GA4 event dimensions, independent image endpoint and private 7-day or 28-day report. Keep both What’s New markers in sync, with Support the creator pinned above release items.

The paired test uses local builds, intercepted requests, a mock publisher, mocked clipboard and share APIs, and a local analytics queue. Build this site with `NEXT_PUBLIC_GA_ID=G-AETEST0001` for the test only. Build the matching Dashboard checkout separately. With Playwright browsers available, run the following from this checkout.

```sh
node --test scripts/distribution.test.mjs
export AE_DASH_ROOT=../dash
node scripts/distribution-browser.mjs chromium
node scripts/distribution-browser.mjs webkit
```

The browser test accepts an optional `AE_CHROME_BIN` executable, an existing screenshot directory `AE_QA_OUT` and a local share card fixture `AE_TEST_REPORT_PNG`. It uses a bundled PNG when no fixture is supplied. Run the template checks against a real test card before visual review.
