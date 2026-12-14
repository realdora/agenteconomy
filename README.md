<!-- The artwork is local so the project name also renders offline. -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="dashboard/assets/transfer-dark-static.svg">
  <img src="dashboard/assets/transfer-light-static.svg" width="320" alt="AgentEconomy">
</picture>

AgentEconomy tracks how AI agents find services, work and pay. Explore company disclosures, web adoption, developer activity and public blockchain data.

**[Open the dashboard](https://dashboard.agenteconomy.to/)** · [Monthly reports](https://agenteconomy.to/reports) · [Data API](https://dashboard.agenteconomy.to/data-api) · [Methodology](https://dashboard.agenteconomy.to/methodology) · [Website](https://agenteconomy.to/)

## Get the data

The public JSON feeds require no account or API key. To read the most recent complete day of tracked x402 activity, run

```sh
curl -fsSL https://agenteconomy.to/data.json | jq '.x402.daily[-1] | {day, txs}'
```

| Feed | What it contains |
| --- | --- |
| [data.json](https://agenteconomy.to/data.json) | Protocol activity, x402 transfer volume, facilitator breakdowns and ERC-8004 registrations |
| [commerce-disclosures.json](https://dashboard.agenteconomy.to/commerce-disclosures.json) | Reviewed public announcements with reporting periods, sources and limitations |
| [web-sources.json](https://dashboard.agenteconomy.to/web-sources.json) | Cloudflare Radar scans, software adoption, service directories, AI demand and token markets |
| [coverage-extensions.json](https://dashboard.agenteconomy.to/coverage-extensions.json) | Virtuals ACP V2 job events and ERC-8004 registration sources |
| [tempo-data.json](https://dashboard.agenteconomy.to/tempo-data.json) | Tempo MPP channel activity |
| [monthly-reports.json](https://dashboard.agenteconomy.to/monthly-reports.json) | Published monthly editions and their comparison data |

See the [OpenAPI document](https://agenteconomy.to/openapi.json) for programmatic access. When citing data, include the metric, period, observation date and feed URL.

## How to read the numbers

- **On-chain activity.** The dashboard covers x402, Olas, Virtuals ACP, ERC-8004, Tempo MPP, Base agentic activity and Masumi. Each protocol has its own unit. One person or agent can generate many events, and the same activity can appear in more than one series.
- **Payments.** x402 daily activity and cumulative transaction counts use different source tables. Gross transfer volume includes transfers associated with tracked addresses and can include multiple transfers per transaction. A gross total alone cannot establish the value of purchases.
- **Web adoption.** Cloudflare Radar reports domains where a check was detected. A domain can expose several standards. A detection can reflect a partial implementation.
- **Company disclosures.** A payment pilot, an issuer count and a referral statistic describe different things. Each [disclosure](dashboard/disclosures.json) retains its reporting period, source and limitations.

Check the date on each series. Collectors run on separate schedules and may keep the last verified observation when a refresh fails. Missing observations and measured zeroes have different meanings.

## Run the dashboard locally

Use Node.js 24 with Bash or Zsh. This build reads the snapshots in the checkout and does not execute Dune queries.

```sh
npm ci
mkdir -p dashboard/data
cp public/{data,web-sources,tempo-data,coverage-extensions,monthly-reports}.json dashboard/data/
npm run build:dashboard
node dashboard/verify.mjs
node dashboard/serve.mjs
```

Open [localhost:8080](http://127.0.0.1:8080/). The preview server binds only to the loopback address.

## Contribute

[Submit a source](https://dashboard.agenteconomy.to/#submit-source) for private review. Only the source name is required. Add a public link, contact email or details about the metric if available. For public discussion, [open a GitHub issue](https://github.com/realdora/agenteconomy/issues/new/choose). Keep credentials and personal information out of public issues.

For changes to the collectors, run `npm test` and `node --test scripts/quality/*.test.mjs scripts/coverage/*.test.mjs`. The test harness uses fixtures and a local mock service. Live refresh commands can consume credits.

| Working on | Start here |
| --- | --- |
| Dashboard and charts | [Static site](dashboard/) · [Build script](dashboard/build.mjs) |
| Landing page and report reader | [Website branch](https://github.com/realdora/agenteconomy/tree/v4-nextjs-redesign) |
| Collection and verification | [Query definitions](scripts/dune/owned/) · [Web adoption](scripts/commerce/) · [Monthly reports](scripts/reports/) |
| Operations | [Scheduled jobs](.github/workflows/) · [Monitoring](ops/monitor/) · [Audits](ops/audit/) · [Measurement](docs/operations/measurement-dashboard.md) |
| Earlier work | [Archived decisions and handoff](docs/archive/) |

MIT · Built by [@realdora_eth](https://x.com/realdora_eth)
