// AN-2 — machine-readable data contract for the agent-economy feeds.
// Served at https://agenteconomy.to/openapi.json so agents can discover the exact
// shape (fields, units, examples) of the six public JSON feeds, validate
// responses, and codegen clients. CORS-open; linked from llms.txt + JSON-LD.

const SITE = "https://agenteconomy.to";

// A monetary amount or count with an explicit unit for agent consumers (OpenAPI has no
// native unit, so units live in `description` + the `x-unit` extension).
const num = (description: string, unit: string, example?: number) => ({
  type: unit === "USD" ? "number" : "integer",
  description,
  "x-unit": unit,
  ...(example !== undefined ? { example } : {}),
});

const timestamp = { type: "string", format: "date-time" };
const date = { type: "string", format: "date" };
const text = { type: "string" };
const arrayOf = (properties: Record<string, unknown>) => ({ type: "array", items: { type: "object", properties } });
function endpoint(operationId: string, summary: string, schema: string) {
  return { get: {
    operationId, summary,
    responses: {
      "200": { description: summary, content: { "application/json": { schema: { $ref: "#/components/schemas/" + schema } } } },
      "502": { description: "Source unavailable. Keep missing observations separate from zero." },
    },
  } };
}

const openapi = {
  openapi: "3.1.0",
  info: {
    title: "AgentEconomy Data API",
    version: "1.2.0",
    summary: "Public data on AI agent commerce, services, adoption and protocol activity.",
    description:
      "Company disclosures preserve the publication date, reporting period and original URL. " +
      "Use per-section dates for web data and observation dates for protocol activity. " +
      "The feed timestamp only indicates when the file was assembled. No account or API key required.",
    termsOfService: `${SITE}/data/terms`,
    "x-data-reuse": `${SITE}/data/usage-v1`,
    contact: { name: "AgentEconomy", url: SITE + "/data", email: "dora@dorajiang.com" },
  },
  servers: [{ url: SITE }],
  externalDocs: { url: SITE + "/data#mcp", description: "Read-only MCP tools and usage examples" },
  paths: {
    "/monthly-reports.json": endpoint("getMonthlyReports", "Frozen monthly editions and revisions with supporting observations.", "MonthlyReports"),
    "/coverage-extensions.json": endpoint("getCoverage", "ACP V2 jobs and ERC-8004 registration sources.", "CoverageFeed"),
    "/tempo-data.json": endpoint("getTempoEvents", "Tempo payment channel events and scan boundaries.", "TempoFeed"),
    "/commerce-disclosures.json": {
      get: {
        operationId: "getCommerceDisclosures",
        summary: "Reviewed company disclosures on agentic commerce.",
        description: "Irregular publications. Periods may overlap and units differ. Do not sum values or infer zero during gaps.",
        responses: {
          "200": {
            description: "Dated reports with original announcements and limits.",
            content: { "application/json": { schema: { type: "array", items: { $ref: "#/components/schemas/CommerceDisclosure" } } } },
          },
        },
      },
    },
    "/data.json": {
      get: {
        operationId: "getOnChainData",
        summary: "On-chain agent-payment activity (measured).",
        description: "Cumulative + time-series metrics per tracked protocol, built from public on-chain data.",
        responses: {
          "200": {
            description: "The on-chain feed.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/OnChainFeed" } } },
          },
        },
      },
    },
    "/web-sources.json": {
      get: {
        operationId: "getOffChainSignal",
        summary: "Off-chain agent-economy signal (sourced).",
        description: "Market, supply and developer-adoption lenses the on-chain feed can't show. Web-sourced.",
        responses: {
          "200": {
            description: "The off-chain feed.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/OffChainFeed" } } },
          },
        },
      },
    },
  },
  components: {
    schemas: {
TempoFeed: {
        type: "object", required: ["updatedAt", "daily"],
        properties: {
          updatedAt: timestamp,
          totalEvents: num("Channel events, also represented in data.json.tempoMpp", "events"),
          uniquePayers: num("Distinct payer addresses", "addresses"),
          uniquePayees: num("Distinct payee addresses", "addresses"),
          byType: { type: "object", additionalProperties: num("Events of this type", "events") },
          coverage: { type: "object", description: "Scan boundaries. The last day can be incomplete." },
          daily: arrayOf({
            day: date, events: num("Events for this date", "events"),
            payers: num("Distinct payers for this date", "addresses"), payees: num("Distinct payees for this date", "addresses"),
          }),
        },
      },
      CoverageFeed: {
        type: "object", required: ["runs"],
        properties: {
          updatedAt: timestamp,
          runs: { type: "object", description: "Status of the last attempt per section. A failed attempt can retain an earlier observation." },
          acpV2: {
            type: ["object", "null"], description: "Virtuals ACP V2 on covered EVM deployments. Counts jobs at each stage. Do not combine with legacy memo counts.",
            properties: {
              asOf: date, since: date, covers: text, excludes: text,
              daily: arrayOf({ day: date, chain: text, created: num("Created", "jobs"), completed: num("Completed", "jobs"),
                clients: num("Distinct clients per chain and day", "addresses"), providers: num("Distinct providers per chain and day", "addresses") }),
            },
          },
          erc8004Sources: {
            type: ["object", "null"], description: "Registration source analysis. Use data.json.erc8004Registry for registry totals.",
            properties: {
              asOf: date, since: date, reconcile: { type: "object", description: "Coverage differences relative to registry counts" },
              daily: arrayOf({ day: date, total: num("Registrations observed", "registrations"),
                exLargestSource: num("Registrations excluding the largest source", "registrations") }),
            },
          },
        },
      },
      MonthlyReports: {
        type: "object", required: ["schema", "updatedAt", "reports"],
        properties: {
          schema: { type: "integer" }, updatedAt: timestamp,
          reports: {
            type: "object", description: "Keyed by YYYY-MM. A comparison baseline may predate the first public report.",
            additionalProperties: {
              type: "object", required: ["revisions"],
              properties: {
                revisions: { type: "array", minItems: 1, items: { $ref: "#/components/schemas/Edition" } },
              },
            },
          },
        },
      },
      Edition: {
        type: "object", required: ["month", "revision", "publishedAt", "metrics", "omissions"],
        properties: {
          month: text, revision: { type: "integer", minimum: 1 }, publishedAt: timestamp,
          note: text, source: { type: "object" }, omissions: { type: "array", items: text },
          metrics: arrayOf({
            id: text, label: text, family: text, unit: { type: "string", enum: ["count", "USD"] },
            value: { type: "number", description: "Frozen value in the metric's own unit." },
            start: date, end: date, grain: { type: "string", enum: ["day", "week", "month"] },
            sourceAsOf: timestamp, comparisonKey: text,
            momPct: { type: ["number", "null"], description: "Month-over-month change in percent. Null when no comparable observation exists." },
            rows: arrayOf({ date, value: { type: "number" } }),
          }),
        },
      },
      CommerceDisclosure: {
        type: "object",
        required: ["id", "company", "date", "type", "period", "label", "value", "title", "fact", "limit", "url"],
        properties: {
          id: { type: "string" }, company: { type: "string" },
          date: { type: "string", format: "date", description: "Publication date" },
          period: { type: "string", description: "Reporting window in the announcement" },
          type: { type: "string" }, title: { type: "string" },
          fact: { type: "string" }, limit: { type: "string" },
          label: { type: "string" },
          value: { type: "string", description: "Display value with qualifiers. Empty when no exact figure was provided." },
          url: { type: "string", format: "uri", description: "Original announcement" },
        },
      },
      Source: {
        type: "object",
        description: "Provenance for an on-chain metric.",
        properties: {
          name: { type: "string", example: "x402 Payment Analytics" },
          author: { type: "string", example: "@thechriscen" },
          queryId: { type: "integer", description: "Dune query id", example: 6058135 },
        },
      },
      DailyPoint: {
        type: "object",
        properties: { day: { type: "string", format: "date", example: "2026-04-06" }, txs: num("Transactions that day", "transactions") },
      },
      OnChainFeed: {
        type: "object",
        required: ["updatedAt", "x402"],
        properties: {
          updatedAt: { type: "string", format: "date-time", description: "When the feed was last regenerated." },
          sources: { type: "array", items: { $ref: "#/components/schemas/Source" } },
          x402: {
            type: "object",
            description: "HTTP 402 payment standard for agents. The chains breakdown uses broader address activity and cannot be summed to totalTxs.",
            properties: {
              totalTxs: num("Tracked EVM transactions and Solana transfers through x402 facilitators. This includes repeat activity.", "transactions", 150005139),
              totalVolume: num("Cumulative gross transfer volume. Repeated transfers can move the same funds. This is not revenue.", "USD", 40700000),
              facilitatorsTracked: num("Distinct facilitators tracked", "count"),
              chainsTracked: num("Chains tracked", "count"),
              monthly: { type: "array", items: { type: "object", properties: { month: { type: "string" }, txs: num("Monthly transactions", "transactions"), vol: num("Monthly volume", "USD") } } },
              daily: { type: "array", items: { $ref: "#/components/schemas/DailyPoint" } },
              protocols: { type: "array", description: "Per-facilitator share.", items: { type: "object", properties: { name: { type: "string" }, share: { type: "number", description: "Rounded percentage of activity, from 0 to 100", "x-unit": "percent" }, color: { type: "string" } } } },
              chains: { type: "array", items: { type: "object", properties: { name: { type: "string" }, txs: num("Transactions on chain", "transactions"), color: { type: "string" } } } },
            },
          },
          baseAgentic: { type: "object", description: "Base agentic-ecosystem activity (context, not a standard).", properties: { totalTxs: num("Cumulative transactions", "transactions"), daily: { type: "array", items: { $ref: "#/components/schemas/DailyPoint" } } } },
          virtualsAcp: { type: "object", description: "Virtuals Agent Commerce Protocol.", properties: { totalMemos: num("Legacy Base NewMemo events. Multiple memos may describe one job. See coverage-extensions.json for ACP V2.", "memos"), daily: { type: "array", items: { type: "object", properties: { day: { type: "string", format: "date" }, memos: num("Memos that day", "memos") } } } } },
          tempoMpp: { type: "object", description: "Tempo Machine Payments Protocol. Each record counts a channel event, and a channel may support many requests.", properties: { totalEvents: num("Cumulative events", "events"), uniquePayers: num("Distinct payers", "count"), uniquePayees: num("Distinct payees", "count") } },
          erc8004Registry: { type: "object", description: "ERC-8004 agent trust registry.", properties: { totalAgents: num("Cumulative registration events on mainnets. Identities may share an operator.", "agents"), chainsTracked: num("Chains tracked", "count"), chains: { type: "array", items: { type: "object", properties: { name: { type: "string" }, agents: num("Registration events on this chain", "agents") } } }, daily: { type: "array", items: { type: "object", properties: { day: { type: "string", format: "date" }, agents: num("Agents that day", "agents") } } } } },
          olas: { type: "object", description: "Olas autonomous-agent network.", properties: { totalTxs: num("Cumulative transactions", "transactions"), chains: { type: "array", items: { type: "object", properties: { name: { type: "string" }, txs: num("Transactions on chain", "transactions") } } }, weekly: { type: "array", items: { type: "object", properties: { week: { type: "string" }, txs: num("Weekly transactions", "transactions") } } } } },
        },
      },
      OffChainFeed: {
        type: "object",
        required: ["updatedAt", "schema"],
        properties: {
          updatedAt: { type: "string", format: "date-time" },
          schema: { type: "integer", description: "Schema version of this feed.", example: 2 },
          staleSections: { type: "array", items: text, description: "Sections retaining an earlier observation." },
          agentTokens: {
            type: "object",
            description: "Agent-token market (CoinGecko). Basket is hand-curated; category totals include some memecoins.",
            properties: {
              asOf: { type: "string", format: "date-time" },
              basketMcap: num("Curated agent-token basket market cap", "USD", 1227429119),
              basketVol24h: num("Basket 24h trading volume", "USD"),
              basket: { type: "array", items: { type: "object", properties: { label: { type: "string" }, symbol: { type: "string" }, note: { type: "string" }, mcap: num("Market cap", "USD"), price: { type: "number", "x-unit": "USD" }, change24h: { type: "number", "x-unit": "percent" } } } },
              categories: { type: "array", items: { type: "object", properties: { name: { type: "string" }, mcap: num("Category market cap", "USD"), vol24h: num("Category 24h volume", "USD") } } },
              note: { type: "string" },
            },
          },
          x402CatalogCheck: { type: "object", description: "Coinbase service listings checked each Web run. A retained total keeps its original asOf timestamp.", properties: {
            mode: {type:"string"}, missingReports: {type:"integer", minimum:0}, reportProblem: {type:"string"},
            failedScans: {type:"integer", minimum:0, description:"Consecutive failed daily domain checks."},
            scan: {type:"object", description:"Last daily domain attempt, including failures.", properties:{
              startedAt:{type:"string",format:"date-time"},checkedAt:{type:"string",format:"date-time"}
            }},
            checkedAt: {type:"string", format:"date-time"}, reported: {type:"object", properties: {
              total: num("Service listings reported by Coinbase", "listings"), asOf: {type:"string", format:"date-time"}
            }}
          }},
          x402Services: { type: "object", description: "Daily verified domain snapshot. Its stale flag applies only to the scan. Use x402CatalogCheck.reported for the listing total and date.", properties: { asOf: { type: "string", format: "date-time" }, uniqueProviders: num("Unique provider domains", "providers", 904), totalListings: num("Listings in this domain scan", "listings"), top2ListingSharePct: num("Top-2 domains' share of listings", "percent"), note: { type: "string" } } },
          agentSupply: { type: "object", description: "Agents/tools agents can call.", properties: { asOf: { type: "string", format: "date-time" }, officialMcpServers: num("Servers in the official MCP Registry", "servers", 11644), walk: { type: "object", properties: { count: { type: "integer" }, pages: { type: "integer" }, exhausted: { type: "boolean" }, sha256: { type: "string" } } }, smitheryMcpServers: num("Last recorded Smithery listing count", "servers"), smitheryAsOf: { type: "string", format: "date-time" }, smitheryStatus: { type: "string", enum: ["historical"] }, note: { type: "string" } } },
          virtuals: { type: "object", description: "Virtuals Protocol launchpad + ACP economy.", properties: { asOf: { type: "string", format: "date-time" }, launchedAsOf: { type: "string", format: "date-time" }, acpAsOf: { type: "string", format: "date-time" }, staleParts: { type: "array", items: { type: "string", enum: ["launches", "registrations", "aggregates"] } }, launchedAgents: num("Agents launched", "agents", 46540), acpRegisteredAgents: num("ACP-registered agents", "agents"), aggregates: { type: "object", properties: { asOf: { type: "string", format: "date-time" }, grossAgenticUsd: num("Gross agentic value transacted", "USD", 429976414), totalJobs: num("Total ACP jobs", "jobs"), successfulJobs: num("Successful ACP jobs", "jobs") } } } },
          devAdoption: { type: "object", description: "Agent-payment SDK downloads (npm + PyPI), 4-week trailing avg; includes CI/mirror traffic.", properties: { asOf: { type: "string", format: "date-time" }, totalWeeklyAvg4w: num("Weekly downloads across the SDK basket", "downloads/week", 418549), components: { type: "array", items: { type: "object", properties: { registry: { type: "string", enum: ["npm", "pypi"] }, pkg: { type: "string" }, weeklyAvg4w: num("Weekly downloads", "downloads/week") } } }, note: { type: "string" } } },
          masumi: { type: "object", description: "Masumi mainnet escrow payments (Cardano).", properties: { asOf: { type: "string", format: "date-time" }, totalTxs: num("Escrow-contract transactions", "transactions", 31044), weekly: arrayOf({ week: date, txs: num("Escrow transactions in a Monday-start week, possibly partial", "transactions") }), note: { type: "string" } } },
          solanaAgents: { type: "object", description: "Solana agent-identity registries via getProgramAccounts (public RPC). Account counts are upper bounds.", properties: { asOf: { type: "string", format: "date-time" }, totalAccounts: num("Total accounts across Solana agent registries", "accounts", 2900), registries: { type: "array", items: { type: "object", properties: { key: { type: "string" }, label: { type: "string" }, program: { type: "string", description: "Program id" }, accounts: num("Accounts owned by the program", "accounts") } } }, note: { type: "string" } } },
          standardsAdoption: { type: "object", description: "Weekly Cloudflare Radar agent-readiness scan. Radar API data is licensed under CC BY-NC 4.0 (https://creativecommons.org/licenses/by-nc/4.0/). Use meta.date for the scan week. Checks can overlap and have different denominators. Counts measure domains, not purchases.", properties: { asOf: { type: "string", format: "date-time" }, rows: { type: "array", items: { type: "object", properties: { check: { type: "string" }, value: num("Domains serving this standard", "domains") } } }, meta: { type: "object", properties: { date: { type: "string", format: "date" }, totalDomains: num("Domains crawled", "domains"), successfulDomains: num("Domains successfully crawled (share denominator)", "domains"), normalization: { type: "string" }, lastUpdated: date } }, prevMonth: { type: "object", description: "Prior monthly scan for MoM, or null if not yet available.", properties: { date: { type: "string", format: "date" }, rows: { type: "array", items: { type: "object", properties: { check: { type: "string" }, value: num("Domains serving this standard", "domains") } } } } }, note: { type: "string" } } },
          inferenceDemand: { type: "object", description: "Demand-side inference context (OpenRouter). Tokenizer-specific — totals not comparable across models.", properties: { asOf: { type: "string", format: "date-time" }, windowDays: num("Trailing window length", "days"), totalTokens: num("Total inference tokens over the window", "tokens"), attribution: { type: "string" }, days: { type: "array", items: { type: "object", properties: { date: { type: "string", format: "date" }, tokens: num("Tokens that day", "tokens") } } }, note: { type: "string" } } },
          x402TokenSplit: { type: "object", description: "x402 settlement token split. Use the reported observation window.", properties: { asOf: { type: "string", format: "date-time" }, windowDays: num("Trailing window length", "days"), usdcSharePct: { type: "number", description: "USDC share of settled agent payments (0–100)", "x-unit": "percent" }, totalPayments: num("Payments measured in the window", "payments"), note: { type: "string" } } },
        },
      },
    },
  },
};

export function GET() {
  return new Response(JSON.stringify(openapi, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
