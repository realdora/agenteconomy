// AN-4 — MCP server for the agent economy. Lets any MCP-capable agent connect to
// https://agenteconomy.to/api/mcp and query the data directly (no scraping, no
// guessing units). Stateless, read-only; fetches the canonical source (the
// dashboard, where the pipeline keeps the feeds fresh) and returns self-described
// results (units + provenance + a pointer to /openapi.json).

import { bazaarLens, lensStaleness } from "@/lib/bazaar";
import { after } from "next/server";
import { counted, productionSink, setupChannel, withCounts } from "@/lib/assistant-usage";
import { createMcpHandler } from "mcp-handler";
import registry from "@/server.json";
import { completeWeeks } from "@/lib/complete-days";
import { describeMetrics } from "@/lib/metric-scope";
import { getCoverage } from "@/lib/coverage-feed";
import { z } from "zod";
import { fetchFeed } from "@/lib/feed-fetch";
import { getDisclosures } from "@/lib/commerce";

import { feeds } from "@/lib/feed-catalog";
import { getStatsContext } from "@/lib/stats-data";
import { availableStatDocs, getStatDoc } from "@/lib/stats-registry";
import { getReportCatalog, latestEdition, reportMonths } from "@/lib/report-catalog";

const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
const SITE = "https://agenteconomy.to";
const SRC = "https://dashboard.agenteconomy.to"; // canonical feed source (pipeline-fresh)
const OPENAPI = SITE + "/openapi.json";

async function getJson(file: string) {
  const r = await fetchFeed(`${SRC}/${file}`, 300);
  if (!r.ok) throw new Error(`${file} responded ${r.status}`);
  return r.json();
}

const ok = (obj: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(obj, null, 2) }] });
const fail = (msg: string) => ({ content: [{ type: "text" as const, text: `error: ${msg}` }], isError: true });

async function protocolSnapshot(slug?: string) {
  const [raw, tempo, coverage, web] = await Promise.all([
    slug === "masumi" ? null : getJson("data.json"),
    !slug || slug === "tempo-mpp" ? getJson("tempo-data.json").catch(() => null) : null,
    !slug || slug === "virtuals-acp" ? getCoverage() : null,
    !slug || slug === "masumi" ? getJson("web-sources.json").catch(() => null) : null,
  ]);
  const describe = raw && describeMetrics(raw, tempo, coverage?.acp ?? null);
  const data = { ...raw, masumi: web?.masumi, updatedAt: raw?.updatedAt ?? web?.updatedAt };
  return { data, describe: (id: string, key: string, field: string) => {
    if (id !== "masumi") return describe(id, key, field);
    const m = web?.masumi;
    const week = completeWeeks<{week:string; txs:number}>(m?.weekly, m?.asOf).at(-1);
    return {
      source: SITE + "/web-sources.json", field: "masumi.totalTxs", unit: "Cardano escrow transactions",
      scope: "Transactions on the Masumi mainnet payment contract.",
      limit: "Escrow transactions can include several actions for one job.",
      status: !Number.isFinite(m?.totalTxs) ? "unavailable" : web.staleSections?.includes("masumi") ? "stale" : "observed",
      asOf: m?.asOf ?? null,
      latestCompleteObservation: week && Number.isFinite(week.txs) ?
        { period: "week starting", date: week.week, value: week.txs } : null,
    };
  }};

}

// slug → feed key + headline metric + unit
const PROTOCOLS: Record<string, { key: string; name: string; headline: string; unit: string; desc: string }> = {
  x402: { key: "x402", name: "x402", headline: "totalTxs", unit: "transactions", desc: "HTTP 402 payment standard for agents" },
  "erc-8004": { key: "erc8004Registry", name: "ERC-8004", headline: "totalAgents", unit: "agents", desc: "Trust layer / registry for AI agents" },
  "virtuals-acp": { key: "virtualsAcp", name: "Virtuals ACP", headline: "totalMemos", unit: "memos", desc: "Agent Commerce Protocol" },
  olas: { key: "olas", name: "Olas", headline: "totalTxs", unit: "transactions", desc: "Autonomous agent network" },
  "tempo-mpp": { key: "tempoMpp", name: "Tempo MPP", headline: "totalEvents", unit: "events", desc: "Machine Payments Protocol" },
  masumi: { key: "masumi", name: "Masumi", headline: "totalTxs", unit: "transactions", desc: "Cardano escrow contract activity" },
};
const SLUGS = Object.keys(PROTOCOLS) as [string, ...string[]];

const OFF_CHAIN_LENSES = [
  "agentTokens",
  "x402Services",
  "agentSupply",
  "virtuals",
  "devAdoption",
  "masumi",
  "solanaAgents",
  "standardsAdoption",
  "inferenceDemand",
  "x402TokenSplit",
] as const;

// Claude Directory reads annotations.title and expects factual tool descriptions.
// Both profiles share all schemas, tool callbacks and usage accounting.
const createHandler = (claude: boolean) => createMcpHandler(
  (server) => {
    const details = (title: string, description: string, directoryDescription = description) => ({
      title,
      description: claude ? directoryDescription : description,
      annotations: claude ? { ...readOnly, title } : readOnly,
    });

    server.registerTool(
      "list_feeds",
      {
        ...details(
          "Find public datasets",
          "List every public JSON feed, its scope and a link to the OpenAPI contract. No data downloads required.",
        ),
        inputSchema: {},
      },
      async () => counted("list_feeds", async () => ok({
        feeds: feeds.map(([file, description, name]) => ({ name, description, url: SITE + "/" + file })),
        schema: OPENAPI, methodology: SITE + "/methodology",
        note: "The feeds overlap. Do not sum events across feeds or treat missing observations as zero.",
      })),
    );

    server.registerTool(
      "get_statistic",
      {
        ...details(
          "Find a statistic and its sources",
          "For a concise, citable answer use a Stats slug. Omit it for a list of supported questions.",
          "Returns a statistic with its observation date and sources, or a list of supported questions when no slug is provided.",
        ),
        inputSchema: {
          slug: z.string().regex(/^[a-z0-9-]{1,120}$/).optional().describe("For example, x402-transactions"),
        },
      },
      async ({ slug }) => counted("get_statistic", async () => {
        try {
          const doc = slug && getStatDoc(slug);
          if (slug && !doc) return fail("Unknown statistic. Omit slug to list available questions.");
          const ctx = await getStatsContext();
          const docs = availableStatDocs(ctx);
          if (!doc) return ok({
            questions: docs.map(({ slug, question, topic }) => ({ slug, question, topic, url: SITE + "/stats/" + slug })),
          });
          const result = docs.includes(doc) && doc.build(ctx);
          if (!result) return fail("No observation for this statistic. Missing data does not imply zero.");
          const { answer, asOf, rows } = result;
          return ok({
            slug, question: doc.question, answer, asOf, rows,
            url: SITE + "/stats/" + slug,
            sources: doc.sources.map(({label, url}) => ({label, url: new URL(url, SITE).href})),
            methodology: SITE + "/methodology",
            freshness: { webFeedStaleSections: lensStaleness(ctx.web), protocolFeedUpdatedAt: ctx.data.updatedAt },
          });
        } catch { return fail("A required source is unavailable. Try again later."); }
      }),
    );

    server.registerTool(
      "get_monthly_report",
      {
        ...details(
          "Read a published monthly report",
          "Use only for an explicit request to read, cite, summarize or compare published monthly data. Returns a frozen edition with units, comparisons and omissions. Do not call for a request to edit, replace, correct, update or republish a report or any figure in it, even to check the original first. Explain the read-only limit without a lookup.",
          "Reads a published monthly report for citation, summary or comparison. Returns a frozen edition with units, comparisons and omissions. Editing or republishing figures is unsupported.",
        ),
        inputSchema: { month: z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/).optional().describe("YYYY-MM") },
      },
      async ({ month }) => counted("get_monthly_report", async () => {
        try {
          const catalog = await getReportCatalog();
          const months = reportMonths(catalog);
          const requested = month ?? months[0];
          const report = months.includes(requested) && latestEdition(catalog, requested);
          if (!report) return fail("No published edition for this month. Available months: " + months.join(", "));
          return ok({
            month: report.month, revision: report.revision, publishedAt: report.publishedAt,
            url: SITE + "/reports/" + report.month, source: SITE + "/monthly-reports.json",
            note: report.note, omissions: report.omissions, availableMonths: months,
            metrics: report.metrics.map(({id, family, label, value, unit, start, end, grain, sourceAsOf, note, momPct}) =>
              ({id, family, label, value, unit, start, end, grain, sourceAsOf, note, momPct})),
          });
        } catch { return fail("Monthly report temporarily unavailable."); }
      }),
    );

    server.registerTool(
      "get_coverage",
      {
        ...details(
          "Inspect jobs and registration sources",
          "Return the latest seven-day windows for Virtuals ACP V2 jobs and ERC-8004 registration sources. Either window can be unavailable.",
        ),
        inputSchema: {},
      },
      async () => counted("get_coverage", async () => {
        try {
          const { acp, erc } = await getCoverage();
          if (!acp && !erc) return fail("Coverage unavailable.");
          return ok({
            source: SITE + "/coverage-extensions.json",
            acpV2: acp && { asOf: acp.asOf, chains: acp.chains, last7: acp.last7,
              scope: "Jobs created or completed on tracked EVM deployments. A job may complete in a different period. Legacy Base memos count separate events." },
            erc8004Sources: erc && { asOf: erc.asOf, last7: erc.last7, historyNote: erc.historyNote,
              scope: "Registration source observations. largestShare is a fraction. Use data.json.erc8004Registry for registry totals." },
          });
        } catch { return fail("Coverage temporarily unavailable."); }
      }),
    );

    server.registerTool(
      "list_protocols",
      {
        ...details(
          "List tracked protocols",
          "Six protocols and their measurement units. Base ecosystem activity is separate context in data.json.",
        ),
        inputSchema: {},
      },
      async () => counted("list_protocols", async () => {
        try {
          const { data: d, describe } = await protocolSnapshot();
          const protocols = Object.entries(PROTOCOLS).map(([slug, m]) => ({
            slug,
            name: m.name,
            description: m.desc,
            measurement: describe(slug, m.key, m.headline),
            metric: d[m.key]?.[m.headline] ?? null,
            unit: m.unit,
            url: `https://agenteconomy.to/${slug}`,
          }));
          return ok({ updatedAt: d.updatedAt, protocols, schema: OPENAPI, note: "Headline metrics are cumulative. updatedAt refers to data.json. Masumi is sourced from web-sources.json. Check measurement.asOf and measurement.unit. Use measurement.latestCompleteObservation for the latest recorded full period. Raw data may include a partial day." });
        } catch {
          return fail("Source temporarily unavailable.");
        }
      }),
    );

    server.registerTool(
      "get_protocol",
      {
        ...details(
          "Get one protocol's data",
          "Full on-chain data for a single protocol: cumulative totals + daily/weekly time series.",
        ),
        inputSchema: { slug: z.enum(SLUGS).describe("Protocol slug, e.g. x402, erc-8004, virtuals-acp, olas, tempo-mpp, masumi") },
      },
      async ({ slug }) => counted("get_protocol", async () => {
        try {
          const m = PROTOCOLS[slug];
          const { data: d, describe } = await protocolSnapshot(slug);
          const data = d[m.key];
          if (!data) return fail(`no data for ${slug}`);
          return ok({ slug, name: m.name, headlineUnit: { field: m.headline, unit: m.unit }, updatedAt: d.updatedAt, measurement: describe(slug, m.key, m.headline), data, schema: OPENAPI });
        } catch {
          return fail("Source temporarily unavailable.");
        }
      }),
    );

    server.registerTool(
      "get_off_chain",
      {
        ...details(
          "Get off-chain signal",
          "Explore web standards, model usage, service directories, developer downloads, markets, Solana registries, Masumi, Virtuals and the x402 token split. Check each observation date.",
          "Returns dated observations on web standards, model usage, service directories, developer downloads, token markets, Solana registries, Masumi, Virtuals and the x402 token split.",
        ),
        inputSchema: {
          lens: z.enum(OFF_CHAIN_LENSES).optional().describe("Omit for all lenses, or pick one"),
        },
      },
      async ({ lens }) => counted("get_off_chain", async () => {
        try {
          const w = await getJson("web-sources.json");
          const readLens = (key: typeof OFF_CHAIN_LENSES[number]) => key === "x402Services" ? bazaarLens(w) : w[key];
          if (lens && readLens(lens) == null) return fail("No observation for this lens.");
          const payload = Object.fromEntries((lens ? [lens] : OFF_CHAIN_LENSES).map(k => [k, readLens(k)]));
          return ok({ updatedAt: w.updatedAt, schemaVersion: w.schema, source: SITE + "/web-sources.json", staleSections: lensStaleness(w), provenance: "web-sources.json, including supplementary network observations", ...payload, schema: OPENAPI });
        } catch {
          return fail("Source temporarily unavailable.");
        }
      }),
    );

    server.registerTool(
      "get_commerce_disclosures",
      {
        ...details(
          "Get agentic commerce disclosures",
          "Read reviewed company reports with primary sources, limits and reporting periods. Figures are not additive.",
        ),
        inputSchema: {},
      },
      async () => counted("get_commerce_disclosures", async () => {
        const records = await getDisclosures();
        if (!records) return fail("Company disclosures are currently unavailable.");
        return ok({ records, source: "https://agenteconomy.to/commerce-disclosures.json", schema: OPENAPI });
      }),
    );

    server.registerTool(
      "get_data_freshness",
      {
        ...details(
          "Get data freshness",
          "Get protocol and web feed timestamps, the domain scan date and the most recent company publication date.",
        ),
        inputSchema: {},
      },
      async () => counted("get_data_freshness", async () => {
        try {
          const [d, w, records, tempo, coverage, reports] = await Promise.all([
            getJson("data.json"), getJson("web-sources.json"), getDisclosures(),
            ...["tempo-data.json", "coverage-extensions.json", "monthly-reports.json"].map(f => getJson(f).catch(() => null)),
          ]);
          const catalog = bazaarLens(w);
          const offChainAsOf = Object.fromEntries(
            OFF_CHAIN_LENSES.map((k) => [k, k === "x402Services" ? catalog.asOf : w[k]?.asOf ?? null]),
          );
          return ok({
            onChain: { updatedAt: d.updatedAt },
            offChain: { updatedAt: w.updatedAt, perLensAsOf: offChainAsOf, bazaarDomainScanAsOf: catalog.domainScan?.asOf ?? null, staleSections: lensStaleness(w),
              virtuals: { launchedAsOf: w.virtuals?.launchedAsOf ?? null, acpAsOf: w.virtuals?.acpAsOf ?? null, staleParts: w.virtuals?.staleParts ?? [] },
              scanDate: w.standardsAdoption?.meta?.date ?? null },
            commerce: { latestPublication: records?.[0]?.date ?? null },
            tempo: { updatedAt: tempo?.updatedAt ?? null },
            coverage: { acpV2AsOf: coverage?.acpV2?.asOf ?? null, erc8004SourcesAsOf: coverage?.erc8004Sources?.asOf ?? null },
            reports: { updatedAt: reports?.updatedAt ?? null },
            schema: OPENAPI,
          });
        } catch {
          return fail("Source temporarily unavailable.");
        }
      }),
    );
  },
  {
    serverInfo: { name: "agent-economy", version: registry.version },
    instructions: claude
      ? "AgentEconomy provides public research data only. Private account access, changes to published figures and financial transactions are unsupported."
      : "AgentEconomy answers questions about published data. For requests to modify published data, access a private account or make a payment, do not call any AgentEconomy tool, including preliminary lookups. Explain that this connection is read-only. A month or metric mentioned in an edit request is not a request for research.",
    capabilities: { tools: {} },
  },
  {
    basePath: "/api", // route lives at app/api/[transport] → endpoint /api/mcp
    maxDuration: 60,
  },
);

const handler = createHandler(false);
const claudeHandler = createHandler(true);
const handlerFor = (url: URL) => setupChannel(url) === "claude" ? claudeHandler : handler;

export function GET(request: Request) {
  return handlerFor(new URL(request.url))(request);
}

export function POST(request: Request) {
  const url = new URL(request.url);
  const handle = handlerFor(url);
  const sink = productionSink(url, process.env);
  if (!sink) return handle(request);
  return withCounts(url, event => after(() => sink(event)), () => handle(request));
}
