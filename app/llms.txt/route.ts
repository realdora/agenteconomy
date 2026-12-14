import { dashboardTopics } from "@/lib/dashboard-topics";
import { getProtocol, PROTOCOL_SLUGS } from "@/lib/protocol-data";
import { getStatsContext } from "@/lib/stats-data";
import { availableStatDocs } from "@/lib/stats-registry";

const BASE = "https://agenteconomy.to";

export async function GET() {
  const ctx = await getStatsContext();

  const protocols = PROTOCOL_SLUGS.map((slug) => {
    const protocol = getProtocol(slug);
    return protocol ? `- [${protocol.name}](${BASE}/${protocol.slug}): ${protocol.tagline}` : null;
  }).filter(Boolean);

  // Gated stat pages are omitted until their feed lands.
  const stats = availableStatDocs(ctx).map((doc) => `- [${doc.question}](${BASE}/stats/${doc.slug}): ${doc.seoDescription}`);

  const body = [
    "# agent economy",
    "",
    "> Independent data on AI agent payments, jobs, services, commerce standards, developer activity and markets.",
    "",
    "## Protocols",
    "",
    ...protocols,
    "",
    "## Dashboard topics",
    "",
    ...dashboardTopics.map(({ name, path, summary }) => `- [${name}](https://dashboard.agenteconomy.to${path}): ${summary}`),
    "",
    "## Stats (live, dated answers)",
    "",
    ...stats,
    "",
    "## Monthly reports",
    "",
    `- [State of the Agent Economy](${BASE}/reports): monthly on-chain-measured report — x402 payments, agent registrations, agent-to-agent commerce, machine-payment activity. Free to cite with attribution.`,
    "",
    "## Data API (agent-ready)",
    "",
    "- [data.json](https://agenteconomy.to/data.json): on-chain feed (measured). Keys: x402, olas, virtualsAcp, erc8004Registry, baseAgentic, tempoMpp, sources, updatedAt.",
    "- [web-sources.json](https://agenteconomy.to/web-sources.json): web and supplementary chain sources. Sections include agentTokens, x402Services, agentSupply, virtuals, devAdoption, masumi, solanaAgents, standardsAdoption, inferenceDemand, x402TokenSplit.",
    "- [coverage-extensions.json](https://agenteconomy.to/coverage-extensions.json): scope checks (measured daily). Keys: erc8004Sources (registrations by agent-card source, largest-source share), acpV2 (jobs on Virtuals' current ACP contract, EVM only).",
    "- [openapi.json](https://agenteconomy.to/openapi.json): OpenAPI 3.1 contract — every field, unit, and example. Validate and codegen against this.",
    "- No API key or signup. CORS-open (Access-Control-Allow-Origin: *). Check each section’s asOf and observation date separately from the file’s updatedAt.",
    "",
    "## MCP server (call the data directly)",
    "",
    "- Endpoint: https://agenteconomy.to/api/mcp — Model Context Protocol, streamable HTTP, read-only, stateless, no auth.",
    "- Tools: list_protocols, get_protocol(slug), get_off_chain(lens?), get_data_freshness. Each returns self-described JSON (units + provenance).",
    "",
    "## Methodology",
    "",
    "- [Methodology](https://agenteconomy.to/methodology): How each source is measured and what it covers.",
    "- The on-chain activity index counts protocol events. Service listings, SDK downloads, model usage and token prices are separate metrics.",
    "- Cloudflare Radar reports domains with detected standards by scan week. A domain detection does not establish a purchase.",
    "",
    "## Site",
    "",
    "- [Home](https://agenteconomy.to/): Overview of the agent economy dataset.",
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
