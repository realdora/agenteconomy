import { study } from "@/lib/ucp-study";
import {lessons,lessonUrl,research} from "@/lib/learn";
import { dashboardTopics } from "@/lib/dashboard-topics";
import { getProtocol, PROTOCOL_SLUGS } from "@/lib/protocol-data";
import { getStatsContext } from "@/lib/stats-data";
import { availableStatDocs } from "@/lib/stats-registry";

import { getReportCatalog, reportMonths, latestEdition } from "@/lib/report-catalog";
import { meanings } from "@/lib/metric-scope";

const BASE = "https://agenteconomy.to";
// Keep serving the last good index if a feed is briefly unavailable.
export const revalidate = 3600;

export async function GET() {
  const [ctx, catalog] = await Promise.all([getStatsContext(), getReportCatalog()]);

  const protocols = PROTOCOL_SLUGS.map((slug) => {
    const protocol = getProtocol(slug);
    return protocol ? `- [${protocol.name}](${BASE}/${protocol.slug}): ${protocol.tagline}` : null;
  }).filter(Boolean);

  // Gated stat pages are omitted until their feed lands.
  const stats = availableStatDocs(ctx).map((doc) => `- [${doc.question}](${BASE}/stats/${doc.slug}): ${doc.seoDescription}`);

  const body = [
    "# AgentEconomy",
    "",
    "> Independent research on AI agent commerce, payments, jobs, services, model use and adoption. Each source has its own observation dates and units.",
    "",
    "## Start here",
    "",
    "- [What is the agent economy?](https://agenteconomy.to/stats/what-is-the-agent-economy): The agent economy is the network of people, businesses and software agents that exchange work, services and payments. An AI agent can find a supplier, carry out a task or make a purchase within limits set by the person or organization it represents.",
    "- [Agentic commerce](https://agenteconomy.to/agentic-commerce): Company disclosures on AI shopping, pilots and payments, alongside weekly web adoption. Cite the reporting period, source and limitations.",
    "- [The agent economy, explained in 26 questions](https://agenteconomy.to/stats/guide): December 2026 edition with examples and sources. Use the individual statistics pages for the latest readings.",
    "- [Statistics](https://agenteconomy.to/stats): Research questions with methods and data sources.",
    "",
    "## Learn and original research", "",
    `- [Original research](${BASE}/research): Studies of agent payments and adoption with downloadable evidence.`,
    `- [Citations](${BASE}/citations): Original articles and research using AgentEconomy figures, including Coinbase Institutional, Circle, Rothschild & Co Asset Management, Sygnum Bank and Weiss Ratings.`,
    `- [Learn](${BASE}/learn): Guides to agent data, commerce and payments.`,
    `- [${study.title}](${BASE}${study.path}): ${study.finding} [24 weekly UCP web scans](${BASE}${study.path}/evidence.csv). Published ${study.published}. Revised ${study.revised}.`,
    `- [${research.title}](${BASE}${research.path}): ${research.summary} Updated ${research.revised}.`,
    ...lessons.map(g=>`- [${g.title}](${BASE}${lessonUrl(g)}): ${g.dek}`),
    "",
    "## Protocols",
    "",
    ...protocols,
    "",
    "## Dashboard topics",
    "",
    "- [Agentic commerce dashboard](https://dashboard.agenteconomy.to/agentic-commerce): Compare standards over time and filter announcements by company.",
    ...dashboardTopics.map(({ name, path, summary }) => `- [${name}](https://dashboard.agenteconomy.to${path}): ${summary}`),
    "",
    "## Research by topic",
    "",
    ...stats,
    "",
    "## Monthly reports",
    "",
    `- [State of the Agent Economy](${BASE}/reports): monthly on-chain-measured report — x402 payments, agent registrations, agent-to-agent commerce, machine-payment activity. Free to cite with attribution.`,
    "",
    ...reportMonths(catalog).flatMap(month => {
      const edition = latestEdition(catalog, month);
      return edition ? [`- [${month} report](${BASE}/reports/${month}): Edition ${edition.revision}, published ${edition.publishedAt}. Frozen protocol totals for ${month}. Company disclosures retain their own observation periods.`] : [];
    }),
    "",
    "## Metric definitions", "",
    ...Object.entries(meanings).map(([slug, m]) => `- ${slug} (${m.unit}). ${m.scope} ${m.limit}`),
    "Use the dated observations for comparisons. The file refresh time can be later than the last observation.",
    "",
    "## Data API (agent-ready)",
    "",
    "- [commerce-disclosures.json](https://agenteconomy.to/commerce-disclosures.json): Reviewed announcements with source URLs. The date is the publication date and period is the observation window. Never add these entries together or treat missing reports as zero.",
    "- [data.json](https://agenteconomy.to/data.json): on-chain feed (measured). Keys: x402, olas, virtualsAcp, erc8004Registry, baseAgentic, tempoMpp, sources, updatedAt.",
    "- For x402 Bazaar listings use x402CatalogCheck.reported.total and its asOf timestamp. The x402Services section in the raw feed is a separate domain scan.",
    "- [web-sources.json](https://agenteconomy.to/web-sources.json): web and supplementary chain sources. Sections include agentTokens, x402Services, agentSupply, virtuals, devAdoption, masumi, solanaAgents, standardsAdoption, inferenceDemand, x402TokenSplit.",
    "- [coverage-extensions.json](https://agenteconomy.to/coverage-extensions.json): scope checks (measured daily). Keys: erc8004Sources (registrations by agent-card source, largest-source share), acpV2 (jobs on Virtuals' current ACP contract, EVM only).",
    "- [tempo-data.json](https://agenteconomy.to/tempo-data.json): channel events on Tempo. Overlaps data.json.tempoMpp. Do not add them together.",
    "- [monthly-reports.json](https://agenteconomy.to/monthly-reports.json): frozen monthly editions with revisions, source dates, observations and omissions.",
    "- [openapi.json](https://agenteconomy.to/openapi.json): OpenAPI 3.1 reference for all six feeds.",
    "- No API key or signup. Browser cross-origin access varies by feed. Check each section’s asOf and observation date separately from the file’s updatedAt.",
    "",
    "## MCP server (call the data directly)",
    "",
    "- Endpoint: https://agenteconomy.to/api/mcp — Model Context Protocol, streamable HTTP, read-only, stateless, no auth.",
    "- Start with list_feeds() or get_statistic() to discover datasets or questions. get_statistic(slug) includes sources, dates and the page to cite.",
    "- get_monthly_report(month?) returns a frozen report. get_coverage() separates ACP V2 jobs from legacy memos and ERC-8004 sources from registry totals.",
    "- Tools: list_protocols, get_protocol(slug), get_off_chain(lens?), get_commerce_disclosures, get_data_freshness. Each returns self-described JSON (units + provenance).",
    "",
    "## Methodology",
    "",
    "- [Methodology](https://agenteconomy.to/methodology): How each source is measured and what it covers.",
    "- The on-chain activity index counts protocol events. The series can overlap. It cannot measure global spending or unique agents. Service listings, SDK downloads, model usage and token prices are separate metrics.",
    `- [Data reuse and source licenses](${BASE}/data/usage-v1): Cloudflare Radar API data carries CC BY-NC 4.0. Other sources have separate terms.`,
    "- Cloudflare Radar reports domains with detected standards by scan week. A domain detection does not establish a purchase.",
    "",
    "## Site",
    "",
    "- [Home](https://agenteconomy.to/): Agent economy data and research.",
    "- [Data](https://agenteconomy.to/data): Human-readable schema and access notes.",
    "- [About](https://agenteconomy.to/about): Project principles and ownership.",
    "",
  ].join("\n");

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}
