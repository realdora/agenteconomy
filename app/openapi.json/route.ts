// AN-2 — machine-readable data contract for the agent-economy feeds.
// Served at https://agenteconomy.to/openapi.json so agents can discover the exact
// shape (fields, units, examples) of /data.json and /web-sources.json, validate
// responses, and codegen clients. CORS-open; linked from llms.txt + JSON-LD.

const SITE = "https://agenteconomy.to";

// A money/count integer with an explicit unit for agent consumers (OpenAPI has no
// native unit, so units live in `description` + the `x-unit` extension).
const num = (description: string, unit: string, example?: number) => ({
  type: "integer",
  description,
  "x-unit": unit,
  ...(example !== undefined ? { example } : {}),
});

const openapi = {
  openapi: "3.1.0",
  info: {
    title: "AgentEconomy Data API",
    version: "1.1.0",
    summary: "Public data on AI agent commerce, services, adoption and protocol activity.",
    description:
      "Company disclosures preserve the publication date, reporting period and original URL. " +
      "Use per-section dates for web data and observation dates for protocol activity. " +
      "The feed timestamp only indicates when the file was assembled. No account or API key required.",
    license: { name: "Open data — free to use and cite", url: `${SITE}/about` },
    contact: { name: "AgentEconomy", url: SITE },
  },
  servers: [{ url: SITE }],
  paths: {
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
              protocols: { type: "array", description: "Per-facilitator share.", items: { type: "object", properties: { name: { type: "string" }, share: { type: "number", description: "Share of activity", "x-unit": "fraction" }, color: { type: "string" } } } },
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
          x402Services: { type: "object", description: "x402 Bazaar service supply.", properties: { asOf: { type: "string", format: "date-time" }, uniqueProviders: num("Unique provider domains", "providers", 904), totalListings: num("Raw listings (concentration-skewed)", "listings"), top2ListingSharePct: num("Top-2 domains' share of listings", "percent"), note: { type: "string" } } },
          agentSupply: { type: "object", description: "Agents/tools agents can call.", properties: { asOf: { type: "string", format: "date-time" }, officialMcpServers: num("Servers in the official MCP Registry", "servers", 11644), walk: { type: "object", properties: { count: { type: "integer" }, pages: { type: "integer" }, exhausted: { type: "boolean" }, sha256: { type: "string" } } }, smitheryMcpServers: num("Last recorded Smithery listing count", "servers"), smitheryAsOf: { type: "string", format: "date-time" }, smitheryStatus: { type: "string", enum: ["historical"] }, note: { type: "string" } } },
          virtuals: { type: "object", description: "Virtuals Protocol launchpad + ACP economy.", properties: { asOf: { type: "string", format: "date-time" }, launchedAsOf: { type: "string", format: "date-time" }, acpAsOf: { type: "string", format: "date-time" }, staleParts: { type: "array", items: { type: "string", enum: ["launches", "registrations", "aggregates"] } }, launchedAgents: num("Agents launched", "agents", 46540), acpRegisteredAgents: num("ACP-registered agents", "agents"), aggregates: { type: "object", properties: { asOf: { type: "string", format: "date-time" }, grossAgenticUsd: num("Gross agentic value transacted", "USD", 429976414), totalJobs: num("Total ACP jobs", "jobs"), successfulJobs: num("Successful ACP jobs", "jobs") } } } },
          devAdoption: { type: "object", description: "Agent-payment SDK downloads (npm + PyPI), 4-week trailing avg; includes CI/mirror traffic.", properties: { asOf: { type: "string", format: "date-time" }, totalWeeklyAvg4w: num("Weekly downloads across the SDK basket", "downloads/week", 418549), components: { type: "array", items: { type: "object", properties: { registry: { type: "string", enum: ["npm", "pypi"] }, pkg: { type: "string" }, weeklyAvg4w: num("Weekly downloads", "downloads/week") } } }, note: { type: "string" } } },
          masumi: { type: "object", description: "Masumi mainnet escrow payments (Cardano).", properties: { asOf: { type: "string", format: "date-time" }, totalTxs: num("Escrow-contract transactions", "transactions", 31044), note: { type: "string" } } },
          solanaAgents: { type: "object", description: "Solana agent-identity registries via getProgramAccounts (public RPC). Account counts are upper bounds.", properties: { asOf: { type: "string", format: "date-time" }, totalAccounts: num("Total accounts across Solana agent registries", "accounts", 2900), registries: { type: "array", items: { type: "object", properties: { key: { type: "string" }, label: { type: "string" }, program: { type: "string", description: "Program id" }, accounts: num("Accounts owned by the program", "accounts") } } }, note: { type: "string" } } },
          standardsAdoption: { type: "object", description: "Weekly Cloudflare Radar agent-readiness scan. Use meta.date for the scan week. Checks can overlap and have different denominators. Counts measure domains, not purchases.", properties: { asOf: { type: "string", format: "date-time" }, rows: { type: "array", items: { type: "object", properties: { check: { type: "string" }, value: num("Domains serving this standard", "domains") } } }, meta: { type: "object", properties: { date: { type: "string", format: "date" }, totalDomains: num("Domains crawled", "domains"), successfulDomains: num("Domains successfully crawled (share denominator)", "domains"), normalization: { type: "string" }, lastUpdated: { type: "string", format: "date-time" } } }, prevMonth: { type: "object", description: "Prior monthly scan for MoM, or null if not yet available.", properties: { date: { type: "string", format: "date" }, rows: { type: "array", items: { type: "object", properties: { check: { type: "string" }, value: num("Domains serving this standard", "domains") } } } } }, note: { type: "string" } } },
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
