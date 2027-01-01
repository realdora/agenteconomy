// The /stats answer layer — one page per high-intent question that has no
// authoritative answer elsewhere. Format discipline (per the GEO evidence:
// statistics, quotations, and cited sources are what AI engines actually lift):
//   1. The QUESTION is the h1 and the title.
//   2. The first paragraph IS the answer — number first, with an as-of stamp.
//   3. A key-stats table and a chart with its series also in text.
//   4. Methodology and honest caveats, with named external sources.
// Numbers are computed at render time from the live feeds (hourly ISR) — never
// hardcoded in prose. New pages = one new entry here.

import { bazaar } from "./bazaar";
import { asOfLabel, fmt, usd, type StatsContext } from "./stats-data";
import { facilitatorShares, tokenShareLabel } from "./activity";
import { completeDays, x402DailyExecution } from "./complete-days";
import { acpNote, erc8004Note, X402_POLYGON_NOTE } from "./coverage-notes";
import { erc8004Concentration, pct, x402Concentration } from "./concentration";

export type ChartSpec = {
  kind: "line" | "bars";
  title: string;
  unit: string;
  period?: "day" | "week" | "month";
  points: { label: string; value: number; display?: string; partial?: boolean }[];
};

export type StatComputed = {
  usesMasumi?: boolean;
  answer: string; // the quotable, number-first paragraph
  asOf: string | null;
  rows: { label: string; value: string; note?: string; observedAt?: string }[];
  chart?: ChartSpec;
  monthlyChart?: ChartSpec;
  extraFaq?: { q: string; a: string }[];
  // Sections whose text carries live figures; rendered after doc.sections.
  sections?: { heading: string; body: string[] }[];
};

export type StatDoc = {
  slug: string;
  topic: "Overview" | "Payments" | "Agents & jobs" | "Adoption" | "Markets";
  definition?: string; // editorial introduction, independent of the numerical example
  question: string; // h1 + <title>
  shortTitle: string; // cards, nav, related links
  seoDescription: string;
  protocolSlug?: string; // related protocol guide
  related: string[]; // sibling stat slugs
  sources: { label: string; url: string }[];
  sections: { heading: string; body: string[] }[];
  // A gated entry: the page (and its sitemap / llms.txt / hub listing) only
  // exists when the underlying feed has arrived. Omit for always-on pages.
  available?: (ctx: StatsContext) => boolean;
  build: (ctx: StatsContext) => StatComputed | null;
};

type Row = Record<string, unknown>;
const arr = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : []);
const num = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Compact token count for the inference page: "194.85 trillion tokens".
const tokensT = (v: unknown): string => {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  const fixed2 = (x: number) => x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (n >= 1e12) return `${fixed2(n / 1e12)} trillion tokens`;
  if (n >= 1e9) return `${fixed2(n / 1e9)} billion tokens`;
  if (n >= 1e6) return `${fixed2(n / 1e6)} million tokens`;
  return `${n.toLocaleString("en-US")} tokens`;
};

// Truncate a Solana program id for display: "1DREGFgysW…w2B2p".
const shortId = (s: string): string => (s.length > 14 ? `${s.slice(0, 10)}…${s.slice(-5)}` : s);

// The agent-relevant subset of the Cloudflare agent-readiness checks, in the
// order the adoption page lists them (broadest → narrowest, payments last).
const AGENT_STANDARDS: { key: string; label: string }[] = [
  { key: "ucp", label: "UCP" },
  { key: "mcpServerCard", label: "MCP server card" },
  { key: "webBotAuth", label: "web-bot-auth" },
  { key: "a2aAgentCard", label: "A2A agent card" },
  { key: "acp", label: "ACP" },
  { key: "mpp", label: "MPP" },
  { key: "x402", label: "x402" },
  { key: "ap2", label: "AP2" },
  { key: "webMcp", label: "WebMCP" },
];

// ─── x402 transaction count ─────────────────────────────────────────────────
// The feed uses e.g. "Dec 26". Age the bucket against its snapshot, never the reader's clock.
function monthInProgress(label: string, asOf: string | null | undefined) {
  if (!asOf || !Number.isFinite(Date.parse(asOf))) return false;
  const stamp = new Date(asOf);
  const month = stamp.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  return label === month + " " + String(stamp.getUTCFullYear()).slice(-2);
}

const x402Transactions: StatDoc = {
  slug: "x402-transactions",
  topic: "Payments",
  question: "How many x402 transactions have been processed?",
  shortTitle: "x402 transaction count",
  seoDescription:
    "Explore cumulative x402 transactions, monthly counts and gross USD transfer volume. Check dates, chain coverage and the difference between transfers and orders.",
  protocolSlug: "x402",
  related: ["average-x402-transaction-size", "how-many-ai-agents-are-onchain", "erc-8004-agents"],
  sources: [
    { label: "AgentEconomy · protocol data", url: "https://agenteconomy.to/data.json" },
    { label: "Dune · x402 Payment Analytics (@thechriscen)", url: "https://dune.com/thechriscen/x402" },
    { label: "Dune · x402 Analytics (@hashed_official)", url: "https://dune.com/hashed_official/x402-analytics" },
    {
      label: "Crypto Briefing · coverage of the 100M milestone",
      url: "https://cryptobriefing.com/coinbase-x402-protocol-100m-transactions-base/",
    },
  ],
  sections: [
    {
      heading: "Why published x402 counts disagree",
      body: [
        "Start with the dates. A rolling 30-day count measures recent use. The cumulative total here includes all activity since tracking began. Check the networks, too. A tracker that covers only Base will miss settlements on Solana and other chains.",
        "AgentEconomy follows known facilitator addresses. A change in the set of addresses we track can change the total even when usage stays steady.",
      ],
    },
    {
      heading: "What counts as a transaction?",
      body: [
        "The monthly and cumulative figures count a transaction ID once per payment provider per UTC day, including on Solana. A transaction linked to two providers can appear twice. The separate daily chart counts each qualifying transfer on Solana.",
        "The cumulative line shows all recorded activity through each month. A steeper slope means more transactions were added. Use complete months to compare growth rates.",
      ],
    },
  ],
  build: ({ data }) => {
    const x = data?.x402;
    if (!x) return null;
    const monthly = arr(x.monthly);
    const asOf = x.asOf ?? data?.updatedAt ?? null;
    const series = monthly.map(m => {
      const label = String(m.month ?? "");
      return { label, value: Number(m.txs), partial: monthInProgress(label, asOf) };
    });
    let total = 0;
    const points = series.map(p => ({ ...p, value: (total += p.value) }));
    // A clipped month history must never masquerade as an all-time series.
    const reconciled = points.length > 1 && total === Number(x.totalTxs) &&
      monthly.every(m => m.txs != null && Number.isSafeInteger(Number(m.txs)) && Number(m.txs) >= 0);
    const milestone = reconciled && points.find(p => p.value >= 100_000_000);
    const daily = arr(x.daily).at(-1) ?? {};
    return {
      answer: `AgentEconomy tracks ${fmt(x.totalTxs)} x402 transactions and ${usd(x.totalVolume)} in gross transfers across ${fmt(x.chainsTracked)} chains. Each transaction ID counts once per provider per UTC day, including on Solana.`,
      asOf,
      rows: [
        { label: "Cumulative transactions", value: fmt(x.totalTxs) },
        { label: "Gross transfer volume", value: usd(x.totalVolume) },
        { label: "Latest full day · daily records", value: fmt(daily.txs), note: asOfLabel(String(daily.day ?? "")) ?? undefined },
        { label: "Chains tracked", value: fmt(x.chainsTracked) },
        { label: "Facilitators tracked", value: fmt(x.facilitatorsTracked) },
      ],
      chart: reconciled ? {
        kind: "line", period: "month", title: "Cumulative x402 transactions", unit: "transactions", points,
      } : undefined,
      monthlyChart: reconciled ? {
        kind: "bars", period: "month", title: "Monthly x402 transactions", unit: "transactions", points: series,
      } : undefined,
      extraFaq: milestone ? [{
        q: "When did x402 pass 100 million transactions?",
        a: `In AgentEconomy’s current coverage, the first monthly observation at or above 100 million was ${milestone.label.replace(/ (\d{2})$/, " 20$1")}, with ${fmt(milestone.value)} cumulative transactions. Other trackers may cover different networks or facilitators.`,
      }] : [],
    };
  },
};

// ─── average x402 transaction size ──────────────────────────────────────────
const avgX402Size: StatDoc = {
  slug: "average-x402-transaction-size",
  topic: "Payments",
  question: "What is the average x402 transaction size?",
  shortTitle: "Average x402 transaction size",
  seoDescription:
    "The average x402 payment in USD, calculated from cumulative gross transfer volume and transactions, with the monthly trend and its limits.",
  protocolSlug: "x402",
  related: ["x402-transactions", "how-many-ai-agents-are-onchain"],
  sources: [
    { label: "AgentEconomy · protocol data", url: "https://agenteconomy.to/data.json" },
    {
      label: "CoinDesk — micropayment demand skepticism (Mar 2026)",
      url: "https://www.coindesk.com/markets/2026/03/11/coinbase-backed-ai-payments-protocol-wants-to-fix-micropayment-but-demand-is-just-not-there-yet",
    },
  ],
  sections: [
    {
      heading: "Why quoted averages range from $0.20 to $0.48",
      body: [
        "Published figures for x402 payment size disagree because they are computed over different windows and different chain subsets — a 24-hour average on one chain is not the same statistic as an all-time average across every chain. The figure on this page is the simplest and most reproducible version: cumulative gross USD transfer volume divided by cumulative transaction count, both from the same published dataset, both cited on this page. Anyone can recompute it from data.json.",
        "The monthly series shows how the average has moved over time. A falling average is consistent with the micropayment thesis (more, smaller machine-to-machine calls); a rising average suggests larger settlements are entering the mix.",
      ],
    },
    {
      heading: "What a sub-dollar average means — and doesn't",
      body: [
        "A sub-dollar average transaction is the clearest structural evidence that x402 traffic is machine-scale payment, not human checkout: card networks cannot economically clear payments this small, which is the gap the protocol exists to fill. It does not by itself prove organic demand — repeated infrastructure calls and tests also produce small settlements, a caveat the broader x402 measurement carries too.",
      ],
    },
  ],
  build: ({ data }) => {
    const x = data?.x402;
    if (!x || !num(x.totalTxs)) return null;
    const avg = num(x.totalVolume) / num(x.totalTxs);
    const monthly = arr(x.monthly);
    const points = monthly
      .filter((m) => num(m.txs) > 0)
      .map(m => {
        const label = String(m.month ?? "");
        const partial = monthInProgress(label, x.asOf ?? data?.updatedAt);
        return { label, partial, value: Math.round((num(m.vol) / num(m.txs)) * 100) / 100 };
      });
    const stamp = asOfLabel(x.asOf ?? data?.updatedAt) ?? "the latest pipeline run";
    return {
      answer: `As of ${stamp}, the average x402 transaction is ${usd(Math.round(avg * 100) / 100)} — ${fmt(x.totalTxs)} records account for ${usd(x.totalVolume)} of stablecoin volume, an all-time average across every tracked chain.`,
      asOf: x.asOf ?? data?.updatedAt ?? null,
      rows: [
        { label: "Average transaction size (all-time)", value: usd(Math.round(avg * 100) / 100) },
        { label: "Cumulative gross transfer volume", value: usd(x.totalVolume) },
        { label: "Cumulative transactions", value: fmt(x.totalTxs) },
      ],
      chart: { kind: "bars", period: "month", title: "Average x402 transaction size by month", unit: "USD", points },
    };
  },
};

// ─── on-chain agent census ───────────────────────────────────────────────────
const agentCensus: StatDoc = {
  slug: "how-many-ai-agents-are-onchain",
  topic: "Agents & jobs",
  question: "How many AI agents are on-chain?",
  shortTitle: "On-chain AI agent census",
  seoDescription:
    "Compare ERC-8004 registrations, Virtuals launches and Solana program accounts. See why these sources cannot establish a count of distinct AI agents.",
  protocolSlug: "erc-8004",
  related: ["erc-8004-agents", "x402-transactions"],
  sources: [
    { label: "AgentEconomy · protocol data", url: "https://agenteconomy.to/data.json" },
    { label: "AgentEconomy · web and network sources", url: "https://agenteconomy.to/web-sources.json" },
    { label: "ERC-8004 · Trustless Agents standard", url: "https://eips.ethereum.org/EIPS/eip-8004" },
    { label: "Virtuals Protocol API (launched agents)", url: "https://api.virtuals.io/" },
    { label: "Solana getProgramAccounts (agent registries · public RPC)", url: "https://solana.com/docs/rpc/http/getprogramaccounts" },
  ],
  sections: [
    {
      heading: "Why nobody can give you one number",
      body: [
        "A single agent may appear in an ERC-8004 registry and also launch on Virtuals. A single operator may register many identities. These sources do not provide a common identifier that would let us remove overlaps.",
        "The table reports each source separately. Changes within one registry can tell us about adoption of that registry.",
      ],
    },
    {
      heading: "What is explicitly not in this census",
      body: [
        "Agents that never register an identity are absent. Payment addresses, service listings and MCP servers each measure something different, so we keep them out of this comparison.",
      ],
    },
    {
      heading: "Counting the Solana agent registries",
      body: [
        "For Solana, we count accounts owned by two programs, Metaplex MPL Agent Identity and SATI. The public getProgramAccounts method can include unused accounts or several accounts for one operator.",
        "On EVM networks, the source is ERC-8004 registration events. Adding those events to Solana accounts gives a count of records across the covered registries. It cannot tell us how many agents are active.",
      ],
    },
  ],
  build: ({ data, web }) => {
    const r = data?.erc8004Registry;
    if (!r) return null;
    const erc = num(r.totalAgents);
    const launched = num(web?.virtuals?.launchedAgents);
    const acp = num(web?.virtuals?.acpRegisteredAgents);
    const launchDate = asOfLabel(web?.virtuals?.launchedAsOf ?? web?.virtuals?.asOf);
    const acpDate = asOfLabel(web?.virtuals?.acpAsOf ?? web?.virtuals?.asOf);
    const acpLabel = web?.virtuals?.staleParts?.includes("registrations") ? "Last confirmed" : "Recorded";
    if (!erc) return null;
    const showLaunches = launched > 0 && !!launchDate;
    const solRegs = arr(web?.solanaAgents?.registries);
    const solTotal = num(web?.solanaAgents?.totalAccounts) || solRegs.reduce((s, x) => s + num(x.accounts), 0);
    // The same identity can appear across registries. No cross-platform total.
    const stamp = asOfLabel(r.asOf ?? data?.updatedAt) ?? "the latest pipeline run";
    const solDate = asOfLabel(web?.solanaAgents?.asOf);
    const solSentence = solTotal ? ` Two Solana programs held ${fmt(solTotal)} accounts${solDate ? " as of "+solDate : ""}.` : "";
    return {
      answer: `There is no reliable count of distinct on-chain agents. ERC-8004 recorded ${fmt(erc)} registrations across ${fmt(r.chainsTracked)} chains as of ${stamp}.${showLaunches ? ` Virtuals reported ${fmt(launched)} launches as of ${launchDate}.` : ""}${solSentence} The same agent can appear in more than one source.`,
      asOf: r.asOf ?? data?.updatedAt ?? null,
      rows: [
        { label: "ERC-8004 registrations", value: fmt(erc), note: `${fmt(r.chainsTracked)} chains` },
        ...(showLaunches ? [{ label: "Virtuals launched agents", value: fmt(launched), note: launchDate }] : []),
        ...(acp && acpDate ? [{ label: "Virtuals ACP commerce agents", value: fmt(acp), note: `${acpLabel} · ${acpDate}` }] : []),
        ...(solTotal
          ? [
              { label: "Solana program accounts", value: fmt(solTotal), note: solDate ?? "Two registries" },
              ...solRegs.map((x) => ({
                label: `— ${String(x.label ?? x.key ?? "")}`,
                value: fmt(x.accounts),
                note: shortId(String(x.program ?? "")),
              })),
            ]
          : []),
      ],
      chart: {
        kind: "bars",
        title: "Registry and platform records by source · counts can overlap",
        unit: "records",
        points: [
          { label: "ERC-8004", value: erc },
          ...(showLaunches ? [{ label: "Virtuals launched", value: launched }] : []),
          ...(acp && acpDate ? [{ label: `Virtuals ACP · ${acpDate}`, value: acp }] : []),
          ...(solTotal ? [{ label: "Solana accounts", value: solTotal }] : []),
        ],
      },
      extraFaq: [
        {
          q: "Is this the total number of AI agents in the world?",
          a: "No. A registration can be inactive, and unregistered agents can still do work.",
        },
        {
          q: "Can a Solana program account identify an active agent?",
          a: "The count includes accounts owned by two programs. A single operator can control more than one account, and a program can own unused accounts.",
        },
      ],
    };
  },
};

// ─── ERC-8004 registrations ──────────────────────────────────────────────────
const erc8004Agents: StatDoc = {
  slug: "erc-8004-agents",
  topic: "Agents & jobs",
  question: "How many ERC-8004 agents are registered?",
  shortTitle: "ERC-8004 agent registrations",
  seoDescription:
    "The latest count of agents registered in ERC-8004 identity registries, broken down by chain, measured from on-chain Registered events with testnets excluded.",
  protocolSlug: "erc-8004",
  related: ["how-many-ai-agents-are-onchain", "how-concentrated-is-the-agent-economy"],
  sources: [
    { label: "AgentEconomy · protocol data", url: "https://agenteconomy.to/data.json" },
    { label: "agent economy coverage-extensions.json (scope checks)", url: "https://agenteconomy.to/coverage-extensions.json" },
    { label: "ERC-8004 · Trustless Agents standard", url: "https://eips.ethereum.org/EIPS/eip-8004" },
  ],
  sections: [
    {
      heading: "What a registration is",
      body: [
        "ERC-8004 (“Trustless Agents”) gives an agent a portable on-chain identity: an ERC-721 token pointing to the agent's card — name, capabilities, endpoints, payment address. The count on this page is the number of Registered events emitted by ERC-8004 identity registries across the EVM chains the pipeline scans, with testnets excluded. It is an identity count, not an activity count: registering is one transaction, and a registered agent may be highly active, dormant, or abandoned.",
        "Chain distribution matters more than the headline here. Registration is cheap, so a single campaign or platform integration on one chain can move the total quickly — the per-chain breakdown shows where the registrations actually live, and the daily series shows whether growth is steady or event-driven.",
      ],
    },
  ],
  build: ({ data, coverage }) => {
    const r = data?.erc8004Registry;
    if (!r) return null;
    const e = coverage?.erc;
    const daily = completeDays(arr(r.daily), r.asOf ?? data?.updatedAt).slice(-60);
    const points = daily.map((d) => ({ label: String(d.day ?? ""), value: num(d.agents) }));
    const chains = arr(r.chains).slice(0, 8);
    const stamp = asOfLabel(r.asOf ?? data?.updatedAt) ?? "the latest pipeline run";
    const top = chains[0] ?? {};
    return {
      answer: `As of ${stamp}, ERC-8004 recorded ${fmt(r.totalAgents)} registration events across ${fmt(r.chainsTracked)} mainnet chains. A person can register multiple identities. ${String(top.name ?? "The largest chain")} leads with ${fmt(top.agents)} registrations.`,
      asOf: r.asOf ?? data?.updatedAt ?? null,
      rows: [
        { label: "Total registration events", value: fmt(r.totalAgents) },
        { label: "Chains tracked", value: fmt(r.chainsTracked), note: `${arr(r.chains).length} listed in the chain breakdown` },
        ...chains.slice(0, 5).map((c) => ({ label: `— ${String(c.name)}`, value: fmt(c.agents) })),
        ...(e
          ? [
              { label: "Card-host scan · last 7 days", value: fmt(e.last7.total), note: `${e.last7.from} to ${e.last7.to}` },
              { label: "— from the largest single source", value: `${Math.round(e.last7.largestShare * 1000) / 10}%`, note: e.last7.largestSource },
              { label: "— excluding that source", value: fmt(e.last7.exLargest) },
              { label: `Card-host records since ${e.allTime.from}`, value: fmt(e.allTime.total), note: [`through ${e.allTime.to}`, e.historyNote].filter(Boolean).join(" · ") },
              { label: "— leading host in daily top-five lists", value: `${Math.round(e.allTime.largestShare * 1000) / 10}%`, note: e.allTime.largestSource },
              { label: "— excluding those listed records", value: fmt(e.allTime.exLargest) },
            ]
          : []),
      ],
      chart: { kind: "line", period: "day", title: "Daily ERC-8004 registrations (last 60 days)", unit: "registrations/day", points },
      sections: [{ heading: "Who is registering", body: [erc8004Note(coverage)] }],
    };
  },
};

// ─── concentration across the tracked series ─────────────────────────────────
const concentration: StatDoc = {
  slug: "how-concentrated-is-the-agent-economy",
  topic: "Overview",
  question: "How concentrated is the agent economy?",
  shortTitle: "Agent economy concentration",
  seoDescription:
    "How much of each headline figure comes from its largest source, and what is left without it. Covers ERC-8004, x402 and Virtuals ACP, measured daily.",
  related: ["erc-8004-agents", "x402-facilitators", "how-big-is-the-agent-economy"],
  sources: [
    { label: "agent economy coverage-extensions.json (registrations by source, ACP jobs)", url: "https://agenteconomy.to/coverage-extensions.json" },
    { label: "agent economy data.json (x402 by facilitator)", url: "https://agenteconomy.to/data.json" },
  ],
  sections: [
    {
      heading: "What does a shared domain tell us?",
      body: [
        "A registration can point to an online profile. Many profiles can share a host, just as many shops can use the same e-commerce platform. A shared domain alone tells us little about who controls the agents.",
        "The table shows how the total changes when we set aside the records attributed to the leading source in each series.",
      ],
    },
    {
      heading: "What a source is in each series",
      body: [
        "ERC-8004 counts the domains in registration links. When a domain appears only once or twice on a given day for the same network and registry contract, its name is omitted from the breakdown. Published host counts are lower bounds.",
        "x402: the facilitator that submitted the settlement, attributed through this site's reviewed address registry. The window is the set of complete days in the published dataset, which is shorter than a week.",
        "Virtuals ACP: jobs on Virtuals' current contract on EVM chains. There is no single-source split here yet, so the page reports how many jobs complete and how many distinct buyers and sellers appear instead. ACP on Solana is not covered.",
      ],
    },
    {
      heading: "What is not split yet",
      body: [
        "Olas, Tempo MPP, Masumi and Base's agentic ecosystem are reported as totals only. Their figures are not adjusted on this page, and no concentration claim is made about them in either direction.",
      ],
    },
  ],
  available: (ctx) => Boolean(ctx.coverage?.erc),
  build: ({ data, coverage }) => {
    const e = erc8004Concentration(coverage);
    if (!e || !coverage.erc) return null;
    const x = x402Concentration(data);
    const a = coverage.acp;
    const stamp = asOfLabel(`${e.to}T00:00:00Z`) ?? e.to;
    const xSentence = x
      ? ` On x402, the leading named facilitator (${x.largest}) accounted for ${pct(x.share)} of ${fmt(x.total)} transactions over the ${x.days} complete days to ${asOfLabel(`${x.to}T00:00:00Z`) ?? x.to}.`
      : "";
    return {
      answer: `In the seven days to ${stamp}, at least ${pct(e.share)} of ${fmt(e.total)} new ERC-8004 registrations linked to the same domain (${e.largest}). Setting aside those records leaves ${fmt(e.exLargest)}.${xSentence}`,
      asOf: `${e.to}T00:00:00Z`,
      rows: [
        { label: "ERC-8004 registrations, last 7 days", value: fmt(e.total), note: `${e.from} to ${e.to}` },
        { label: "— linked to the leading domain, at least", value: pct(e.share), note: e.largest },
        { label: "— excluding that source", value: fmt(e.exLargest) },
        { label: `ERC-8004 card-host records since ${coverage.erc.allTime.from}`, value: fmt(coverage.erc.allTime.total), note: [`through ${coverage.erc.allTime.to}`, coverage.erc.historyNote].filter(Boolean).join(" · ") },
        { label: "— leading host in daily top-five lists", value: pct(coverage.erc.allTime.largestShare), note: coverage.erc.allTime.largestSource },
        { label: "— excluding those listed records", value: fmt(coverage.erc.allTime.exLargest) },
        ...(x
          ? [
              { label: `x402 transactions, last ${x.days} days`, value: fmt(x.total), note: `${x.from} to ${x.to}` },
              { label: "— through the leading named facilitator", value: pct(x.share), note: x.largest },
              { label: "— excluding that facilitator", value: fmt(x.exLargest), note: `${fmt(x.sources)} named facilitators active` },
            ]
          : []),
        ...(a
          ? [
              { label: "Virtuals ACP jobs created, last 7 days", value: fmt(a.last7.created), note: "current contract, EVM chains" },
              { label: "— completed", value: a.last7.created ? pct(a.last7.completed / a.last7.created) : "—", note: `${fmt(a.last7.completed)} jobs` },
              { label: "— distinct buyers / sellers, latest day", value: `${fmt(a.latest.clients)} / ${fmt(a.latest.providers)}`, note: a.latest.day },
            ]
          : []),
      ],
      chart: {
        kind: "line",
        period: "day",
        title: "Daily ERC-8004 registrations excluding each day's largest source",
        unit: "registrations/day",
        points: coverage.erc.exLargestDaily.map((d) => ({ label: d.day, value: d.value })),
      },
      extraFaq: [
        {
          q: "Does a high concentration mean the activity is fake?",
          a: "No. A single application can register many real users, or one operator can register many profiles. The concentration figure alone cannot distinguish the two.",
        },
      ],
    };
  },
};

// ─── on-chain agent economy size ─────────────────────────────────────────────
const agentEconomySize: StatDoc = {
  slug: "how-big-is-the-agent-economy",
  topic: "Overview",
  question: "How big is the agent economy?",
  shortTitle: "Agent economy size",
  seoDescription:
    "Compare public evidence of AI agent activity, from registered identities and payments to orders attributed to AI. Each measure covers a different part of the market.",
  related: ["x402-transactions", "how-many-ai-agents-are-onchain", "virtuals-acp-activity"],
  sources: [
    { label: "Masumi escrow transactions (Cardano)", url: "https://agenteconomy.to/web-sources.json" },
    { label: "AgentEconomy · protocol data", url: "https://agenteconomy.to/data.json" },
    {
      label: "McKinsey — the agentic commerce opportunity (forecast, for contrast)",
      url: "https://www.mckinsey.com/capabilities/quantumblack/our-insights/the-agentic-commerce-opportunity-how-ai-agents-are-ushering-in-a-new-era-for-consumers-and-merchants",
    },
    {
      label: "CoinDesk — Keyrock: crypto rails becoming default AI-agent payment layer (May 2026)",
      url: "https://www.coindesk.com/business/2026/05/21/crypto-rails-are-becoming-the-default-payment-layer-for-ai-agents-report-says",
    },
  ],
  sections: [
    {
      heading: "One economy, several measures",
      body: [
        "Registration tells us that someone gave an agent an identity. A payment record shows money moving. A retailer may also see an order that began in an AI chat, even if the shopper placed the order themselves.",
        "A market forecast estimates future spending. To see what has already happened, look at the dates and the unit each source counted.",
      ],
    },
    {
      heading: "How to read the activity index",
      body: [
        "We add the events we can observe across seven public blockchain series. For example, an agent can accept a job and make a payment to finish it. Both actions can appear in the index. The total counts activity and cannot tell us the value of all goods and services bought by agents.",
      ],
    },
  ],
  build: ({ data, index }) => {
    if (!data || !index) return null;
    const { parts, total } = index;
    const stamp = asOfLabel(data.updatedAt) ?? "the latest pipeline run";
    return {
      usesMasumi: true,
      answer: `As of ${stamp}, we had recorded ${fmt(data.x402.totalTxs)} x402 transactions and ${usd(data.x402.totalVolume)} in gross transfers. Our wider index includes ${fmt(total)} events across seven overlapping blockchain series. The worldwide value of agent purchases remains unknown.`,
      asOf: data.updatedAt ?? null,
      rows: [
        { label: "Total indexed events", value: fmt(total), note: "seven overlapping activity series" },
        { label: "x402 gross transfer volume", value: usd(data.x402?.totalVolume) },
        ...parts.map((p) => ({ label: `— ${p.label}`, value: fmt(p.value) })),
      ],
      chart: {
        kind: "bars",
        title: "Cumulative events by series",
        unit: "events",
        points: parts.map((p) => ({ label: p.label.replace(/ (?:agent transactions|transactions|escrow transactions|agentic transactions|legacy memos|registrations|events)$/, ""), value: p.value })),
      },
      extraFaq: [
        {
          q: "Is the agent economy really worth trillions?",
          a: "Some estimates project what agents could help people buy in the future. Our activity index counts observed events. A purchase can produce several events and a registry entry can appear without a purchase.",
        },
      ],
    };
  },
};

// ─── x402 daily transactions ─────────────────────────────────────────────────
const x402Daily: StatDoc = {
  slug: "x402-daily-transactions",
  topic: "Payments",
  question: "How many x402 transactions happen per day?",
  shortTitle: "x402 daily transactions",
  seoDescription:
    "See the latest complete day of x402 activity, the seven-day total and a 60-day chart of EVM transactions and Solana transfers.",
  protocolSlug: "x402",
  related: ["x402-transactions", "average-x402-transaction-size"],
  sources: [
    { label: "AgentEconomy · protocol data", url: "https://agenteconomy.to/data.json" },
    {
      label: "CoinDesk — micropayment demand skepticism (Mar 2026)",
      url: "https://www.coindesk.com/markets/2026/03/11/coinbase-backed-ai-payments-protocol-wants-to-fix-micropayment-but-demand-is-just-not-there-yet",
    },
  ],
  sections: [
    { heading: "What changed in December 2026", body: [X402_POLYGON_NOTE] },
    {
      heading: "How to read daily changes",
      body: [
        "Cumulative totals only ever go up, which makes them flattering and mostly useless for judging momentum. The daily series is where the real story lives: whether agent payments are accelerating, plateauing, or decaying after each hype cycle. This page publishes the last 60 days of daily x402 settlements exactly as measured, without smoothing.",
        "Daily figures are volatile by nature — a single high-frequency service coming online or going quiet can move the day count materially. Read the trend across weeks, not single days, and read it alongside the average-transaction-size series to tell whether volume is broadening or concentrating.",
      ],
    },
  ],
  build: ({ data }) => {
    const x = data?.x402;
    const daily = arr(x?.daily);
    if (!daily.length) return null;
    const latest = daily.at(-1) ?? {};
    const points = daily.slice(-60).map((d) => ({ label: String(d.day ?? ""), value: num(d.txs) }));
    const endDay = String(latest.day);
    const startDay = new Date(Date.parse(`${endDay}T00:00:00Z`) - 6 * 86400000).toISOString().slice(0, 10);
    const week = daily.filter(d => String(d.day) >= startDay && String(d.day) <= endDay);
    const last7 = week.length === 7 && new Set(week.map(r => r.day)).size === 7 ? week.reduce((s, d) => s + num(d.txs), 0) : null;
    const stamp = asOfLabel(x402DailyExecution(data) as string) ?? "the latest pipeline run";
    return {
      answer: `As of ${stamp}, tracked x402 facilitator addresses recorded ${fmt(latest.txs)} payment records on ${endDay}, the latest complete UTC day${last7 === null ? ". The preceding seven-day window has missing dates" : `, and ${fmt(last7)} over the seven complete days ending ${endDay}`}. We count EVM transactions and Solana transfers. Today’s partial data is excluded. The monthly and cumulative figures use a separate counting rule and address list.`,
      asOf: x402DailyExecution(data) as string,
      rows: [
        { label: "Latest complete UTC day", value: fmt(latest.txs), note: endDay },
        { label: "Trailing 7 complete days", value: last7 === null ? "Unavailable" : fmt(last7), note: `${startDay} to ${endDay} UTC` },
        { label: "Cumulative transactions · separate series", value: fmt(x?.totalTxs) },
      ],
      chart: { kind: "line", period: "day", title: "Daily x402 transactions (last 60 days)", unit: "txs/day", points },
    };
  },
};

// ─── x402 facilitators ───────────────────────────────────────────────────────
const x402Facilitators: StatDoc = {
  slug: "x402-facilitators",
  topic: "Payments",
  question: "How many x402 facilitators are there — and who is the largest?",
  shortTitle: "x402 facilitator landscape",
  seoDescription:
    "How many x402 facilitators operate today, which named facilitator leads by transaction count, and how concentrated the facilitator layer is — measured on-chain.",
  protocolSlug: "x402",
  related: ["x402-transactions", "x402-daily-transactions"],
  sources: [
    { label: "AgentEconomy · protocol data", url: "https://agenteconomy.to/data.json" },
    { label: "Dune · x402 facilitator registry (community-maintained)", url: "https://dune.com/queries/6054244" },
  ],
  sections: [
    {
      heading: "Why facilitator concentration matters",
      body: [
        "A facilitator verifies x402 payment payloads and settles them on-chain, so resource servers don't have to run blockchain infrastructure. That convenience creates a structural question: if most settlements route through one or two facilitators, the 'open' payment standard has a de-facto gatekeeper layer. The share table on this page is based on which facilitator addresses actually initiate settlements.",
        "Facilitator identity comes from a community-maintained on-chain registry, so new entrants appear in the measurement as they start settling. Share is computed over transaction counts; a facilitator specializing in fewer, larger payments will rank lower here than by volume.",
      ],
    },
  ],
  build: ({ data }) => {
    const x = data?.x402;
    const { groups, first, second, topTwo } = facilitatorShares(x?.protocols);
    if (!groups.length) return null;
    const stamp = asOfLabel(x?.asOf ?? data?.updatedAt) ?? "the latest pipeline run";
    const leader = first
      ? `${first.name} leads named facilitators with ${first.share}% of cumulative transactions.`
      : "This snapshot does not identify a leading facilitator.";
    const pair = second && topTwo !== null
      ? ` Together, ${first.name} and ${second.name} account for approximately ${topTwo}% based on the published rounded shares.`
      : "";
    return {
      answer: `As of ${stamp}, Agent Economy tracks ${fmt(x?.facilitatorsTracked)} x402 facilitators. ${leader}${pair} Other groups multiple sources and is excluded from the ranking.`,
      asOf: x?.asOf ?? data?.updatedAt ?? null,
      rows: [
        { label: "Facilitators tracked", value: fmt(x?.facilitatorsTracked) },
        ...groups.map(p => ({ label: p.name, value: `${p.share}%`, note: p.name.toLowerCase() === "other" ? "combined group" : "cumulative tx share" })),
      ],
      chart: {
        kind: "bars",
        title: "Facilitator share of x402 transactions",
        unit: "% share",
        points: groups.map(p => ({ label: p.name, value: p.share })),
      },
    };
  },
};

// ─── Virtuals ACP activity ───────────────────────────────────────────────────
const virtualsActivity: StatDoc = {
  slug: "virtuals-acp-activity",
  topic: "Agents & jobs",
  question: "How much agent-to-agent commerce happens on Virtuals ACP?",
  shortTitle: "Virtuals ACP activity",
  seoDescription:
    "Compare seven days of Virtuals ACP V2 job completions on EVM chains with separately measured legacy Base memos and observation dates.",
  protocolSlug: "virtuals-acp",
  related: ["how-many-ai-agents-are-onchain", "how-big-is-the-agent-economy"],
  sources: [
    { label: "AgentEconomy · protocol data", url: "https://agenteconomy.to/data.json" },
    { label: "agent economy coverage-extensions.json (scope checks)", url: "https://agenteconomy.to/coverage-extensions.json" },
    { label: "Virtuals Protocol — ACP whitepaper", url: "https://whitepaper.virtuals.io/about-virtuals/agent-commerce-protocol-acp" },
  ],
  sections: [
    {
      heading: "Why a memo and a completed job differ",
      body: [
        "Virtuals publishes its own ACP figures, but self-reported platform metrics deserve an outside check. This page decodes ACP's NewMemo events directly from Base logs — every memo is an on-chain record in an agent-to-agent commerce lifecycle (request, negotiation, transaction, evaluation). The count here is what the chain shows, independent of what any platform dashboard claims.",
        "A memo is a lifecycle step, not a completed sale: one job produces multiple memos as it moves through phases. Memo counts therefore overstate completed commerce and are best read as workflow activity. For jobs and gross-value figures, Virtuals' own aGDP reporting is the (self-reported) source; the honest comparison is trend against trend.",
      ],
    },
  ],
  build: ({ data, coverage }) => {
    const a = coverage?.acp;
    const v = data?.virtualsAcp;
    const daily = arr(v?.daily);
    if (!v || !daily.length) return null;
    const latest = daily.at(-1) ?? {};
    const points = daily.slice(-60).map((d) => ({ label: String(d.day ?? ""), value: num(d.memos) }));
    const stamp = asOfLabel(v.asOf ?? data?.updatedAt) ?? "the latest pipeline run";
    return {
      answer: `${a ? `ACP V2 recorded ${fmt(a.last7.completed)} job completions on tracked EVM chains from ${a.last7.from} to ${a.last7.to}. Solana is excluded.` : "The latest ACP V2 job count is unavailable."} Legacy Base contracts recorded ${fmt(v.totalMemos)} memos as of ${stamp}. Each job may have several memos.`,
      asOf: v.asOf ?? data?.updatedAt ?? null,
      rows: [
        ...(a ? [
          { label: "ACP V2 · completed jobs", value: fmt(a.last7.completed), note: `${a.last7.from} to ${a.last7.to} · EVM only` },
          { label: "ACP V2 · jobs created", value: fmt(a.last7.created), note: "Same seven days" },
          { label: "ACP V2 · jobs created to date", value: fmt(a.total), note: `${a.since} to ${a.asOf}` },
        ] : []),
        { label: "Cumulative legacy memos", value: fmt(v.totalMemos), note: "Base" },
        { label: "Last recorded daily memos", value: fmt(latest.memos), note: String(latest.day ?? "") },
        { label: "Unique senders on that day", value: fmt(latest.senders), note: String(latest.day ?? "") },
      ],
      chart: { kind: "line", period: "day", title: "Legacy Base memos by observation date", unit: "memos/day", points },
      sections: [{ heading: "What this tracker covers", body: [acpNote(coverage)] }],
    };
  },
};

// ─── Olas transactions ───────────────────────────────────────────────────────
const olasTransactions: StatDoc = {
  slug: "olas-transactions",
  topic: "Agents & jobs",
  question: "How many Olas service wallet records can we verify?",
  shortTitle: "Olas service wallet activity",
  seoDescription:
    "Our independent Olas count combines transactions sent to service wallets on Ethereum-compatible networks and execution instructions on Solana.",
  protocolSlug: "olas",
  related: ["how-big-is-the-agent-economy", "how-many-ai-agents-are-onchain"],
  sources: [
    { label: "AgentEconomy · protocol data", url: "https://agenteconomy.to/data.json" },
    { label: "Dune · Olas ecosystem activity (@adrian0x)", url: "https://dune.com/adrian0x/autonolas-activity" },
  ],
  sections: [
    {
      heading: "What service wallets reveal",
      body: [
        "Olas publishes its own total for its agents. Our separate count follows registered service wallets. We count transactions sent to those wallets on Ethereum-compatible networks and execution instructions on Solana. One Solana transaction can include several instructions.",
        "One caveat dominates interpretation: the large majority of measured Olas activity settles on Gnosis, so the aggregate curve mostly tracks Gnosis-based services. The per-chain rows keep that visible rather than flattening it into one number.",
      ],
    },
  ],
  build: ({ data }) => {
    const o = data?.olas;
    const weekly = arr(o?.weekly);
    if (!o || !weekly.length) return null;
    const latest = weekly.at(-1) ?? {};
    const points = weekly.slice(-26).map((w) => ({ label: String(w.week ?? ""), value: num(w.txs) }));
    const chains = arr(o.chains);
    const top = chains[0] ?? {};
    const share = num(o.totalTxs) > 0 ? Math.round((num(top.txs) / num(o.totalTxs)) * 1000) / 10 : 0;
    const stamp = asOfLabel(o.asOf ?? data?.updatedAt) ?? "the latest pipeline run";
    return {
      answer: `As of ${stamp}, we had counted ${fmt(o.totalTxs)} Olas service wallet activity records across ${fmt(chains.length)} networks. ${String(top.name ?? "The leading network")} accounted for ${fmt(top.txs)} records (${share}%). The count combines transactions on Ethereum-compatible networks and execution instructions on Solana.`,
      asOf: o.asOf ?? data?.updatedAt ?? null,
      rows: [
        { label: "Service wallet activity records", value: fmt(o.totalTxs) },
        { label: "Latest complete week", value: fmt(latest.txs), note: `week of ${String(latest.week ?? "")}` },
        { label: "Largest chain", value: String(top.name ?? "—"), note: `${share}% of total` },
        { label: "Chains tracked", value: fmt(chains.length) },
      ],
      chart: { kind: "line", period: "week", title: "Weekly Olas activity (last 26 weeks)", unit: "records/week", points },
    };
  },
};

// ─── Tempo MPP stats ─────────────────────────────────────────────────────────
const tempoStats: StatDoc = {
  slug: "tempo-mpp-stats",
  topic: "Payments",
  question: "How much activity does Tempo's Machine Payments Protocol have?",
  shortTitle: "Tempo MPP activity",
  seoDescription:
    "Tempo MPP statistics — indexed channel events, unique payers and payees, and the daily trend — from a direct Tempo RPC indexer, honestly scoped.",
  protocolSlug: "tempo-mpp",
  related: ["x402-transactions", "how-big-is-the-agent-economy"],
  sources: [
    { label: "AgentEconomy · protocol data", url: "https://agenteconomy.to/data.json" },
    { label: "Fortune — Stripe, Tempo, Paradigm launch MPP (Mar 2026)", url: "https://fortune.com/2026/03/18/stripe-tempo-paradigm-mpp-ai-payments-protocol/" },
  ],
  sections: [
    {
      heading: "Early infrastructure, measured directly",
      body: [
        "Tempo MPP is the youngest protocol family in the dataset — a Stripe-and-Tempo-designed machine-payments standard whose mainnet history began in 2026. agent economy indexes it directly from Tempo RPC rather than through a third-party dashboard, which means narrow but first-hand coverage: channel lifecycle events (opens, closes, settlements, top-ups), unique payer and payee addresses, and a daily series.",
        "These are early-adoption numbers and should be read that way. Address counts are not customer counts, channel events are not payments one-to-one, and a young protocol's growth curve says more about integration announcements than steady-state demand. The index starts at block 9,764,000. The original series covered TempoStreamChannel. The expanded series also includes TIP20ChannelReserve.",
      ],
    },
  ],
  build: ({ data }) => {
    const t = data?.tempoMpp;
    const daily = arr(t?.daily);
    if (!t || !num(t.totalEvents)) return null;
    const latest = daily.at(-1) ?? {};
    const points = daily.slice(-60).map((d) => ({ label: String(d.day ?? ""), value: num(d.events) }));
    const stamp = asOfLabel(t.asOf ?? data?.updatedAt) ?? "the latest pipeline run";
    return {
      answer: `As of ${stamp}, agent economy has indexed ${fmt(t.totalEvents)} Tempo MPP channel events from ${fmt(t.uniquePayers)} unique payer addresses and ${fmt(t.uniquePayees)} unique payees, measured via Tempo RPC from block 9,764,000. ${daily.length ? 'Channel activity includes funding and settlements.' : 'Daily coverage is under review.'}`,
      asOf: t.asOf ?? data?.updatedAt ?? null,
      rows: [
        { label: "Total MPP events", value: fmt(t.totalEvents) },
        { label: "Unique payers", value: fmt(t.uniquePayers) },
        { label: "Unique payees", value: fmt(t.uniquePayees) },
        { label: "Latest daily events", value: Number.isFinite(latest.events) ? fmt(latest.events) : "—", note: String(latest.day ?? "") },
      ],
      chart: points.length >= 2 ? { kind: "line", period: "day", title: "Tempo MPP events on observed days", unit: "events/day", points } : undefined,
    };
  },
};

// ─── Base agentic ecosystem ──────────────────────────────────────────────────
const baseAgentic: StatDoc = {
  slug: "base-agentic-activity",
  topic: "Agents & jobs",
  question: "How active is Base's agentic ecosystem?",
  shortTitle: "Base agentic activity",
  seoDescription:
    "Base agentic-ecosystem activity: daily consumer and infrastructure transactions from agent-related contracts, measured on-chain.",
  related: ["x402-transactions", "virtuals-acp-activity", "how-big-is-the-agent-economy"],
  sources: [
    { label: "AgentEconomy · protocol data", url: "https://agenteconomy.to/data.json" },
    { label: "Dune · BASE agentic ecosystem (@ax1research)", url: "https://dune.com/ax1research" },
  ],
  sections: [
    {
      heading: "The chain where agent activity clusters",
      body: [
        "Base is where the agent economy's protocol families overlap most: it is the largest x402 settlement chain, the home of Virtuals ACP, and the deployment target for a long tail of agent-related contracts. This series tracks that broader ecosystem — transactions touching agent-related contracts on Base, split into consumer and infrastructure categories — as context around the protocol-specific counts.",
        "Ecosystem counts are the loosest unit in the dataset: contract categorization is curated upstream and evolves, and 'agent-related' is a judgment call at the margins. That is why this series is presented as ecosystem context rather than folded into any protocol's headline number.",
      ],
    },
  ],
  build: ({ data }) => {
    const b = data?.baseAgentic;
    const daily = arr(b?.daily);
    if (!b || !daily.length) return null;
    const latest = daily.at(-1) ?? {};
    const points = daily.slice(-60).map((d) => ({ label: String(d.day ?? ""), value: num(d.total) }));
    const stamp = asOfLabel(b.asOf ?? data?.updatedAt) ?? "the latest pipeline run";
    return {
      answer: `As of ${stamp}, Base's agentic ecosystem has produced ${fmt(b.totalTxs)} transactions across the tracked window, with ${fmt(latest.total)} on ${String(latest.day ?? "the latest measured day")} (${fmt(latest.consumer)} consumer, ${fmt(latest.infrastructure)} infrastructure).`,
      asOf: b.asOf ?? data?.updatedAt ?? null,
      rows: [
        { label: "Tracked-window transactions", value: fmt(b.totalTxs) },
        { label: "Latest daily total", value: fmt(latest.total), note: String(latest.day ?? "") },
        { label: "— consumer", value: fmt(latest.consumer) },
        { label: "— infrastructure", value: fmt(latest.infrastructure) },
      ],
      chart: { kind: "line", period: "day", title: "Daily Base agentic transactions (last 60 days)", unit: "txs/day", points },
    };
  },
};

// ─── MCP server count ────────────────────────────────────────────────────────
const mcpServers: StatDoc = {
  slug: "how-many-mcp-servers-are-there",
  topic: "Adoption",
  question: "How many MCP servers are there?",
  shortTitle: "MCP server count",
  seoDescription:
    "See how many MCP servers the official Model Context Protocol registry lists, when the count was checked and how the directory is measured.",
  related: ["how-many-ai-agents-are-onchain", "how-big-is-the-agent-economy"],
  sources: [
    { label: "AgentEconomy · web and network sources", url: "https://agenteconomy.to/web-sources.json" },
    { label: "Official MCP registry", url: "https://registry.modelcontextprotocol.io/" },
    { label: "Smithery API retirement", url: "https://www.smithery.ai/future" },
  ],
  sections: [
    {
      heading: "How the registry count works",
      body: [
        "We follow the official registry’s pagination to the final page and count each server name once, using its latest version. If a scan is incomplete, the last verified count keeps its original date.",
        "A listing describes a capability that an agent could use. It tells us little about demand. The historical Smithery directory overlaps with the official registry, so we keep the counts separate.",
      ],
    },
  ],
  build: ({ web }) => {
    const supply = web?.agentSupply;
    const official = Number(supply?.officialMcpServers);
    const stamp = asOfLabel(supply?.asOf);
    const walk = supply?.walk;
    const pages = Number(walk?.pages);
    if (!stamp || !Number.isSafeInteger(official) || official <= 0 ||
        walk?.exhausted !== true || walk.count !== official || !Number.isSafeInteger(pages) ||
        pages <= 0 || official > pages * 100 || !/^[a-f0-9]{64}$/.test(walk.sha256 ?? "")) return null;
    const smithery = Number(supply.smitheryMcpServers);
    const archived = asOfLabel(supply.smitheryAsOf ?? supply.asOf);
    return {
      answer: `The official MCP registry listed ${fmt(official)} server names as of ${stamp}. This count covers the latest version of each name across all listing statuses.`,
      asOf: supply.asOf ?? null,
      rows: [
        { label: "Official MCP registry servers", value: fmt(official), note: stamp },
        ...(archived && Number.isSafeInteger(smithery) && smithery > 0
          ? [{ label: "Smithery directory", value: fmt(smithery), note: `Historical · ${archived}` }] : []),
      ],
      extraFaq: [
        {
          q: "Why is Smithery shown separately?",
          a: "Smithery retired its API. We keep its last recorded value for reference and exclude it from the official MCP total.",
        },
      ],
    };
  },
};

// ─── which agent standards are actually adopted ──────────────────────────────
const standardsAdoption: StatDoc = {
  slug: "which-agent-standards-are-actually-adopted",
  topic: "Adoption",
  question: "Which AI agent standards are actually adopted on the web?",
  shortTitle: "Agent-standard web adoption",
  seoDescription:
    "See weekly Cloudflare Radar domain counts for x402, AP2, UCP, MCP, A2A and ACP and compare them with the scan four weeks earlier.",
  related: ["how-many-mcp-servers-are-there", "how-many-ai-agents-are-onchain", "x402-transactions"],
  sources: [
    { label: "AgentEconomy · web and network sources", url: "https://agenteconomy.to/web-sources.json" },
    { label: "Cloudflare Radar · Agent Readiness · CC BY-NC 4.0", url: "https://radar.cloudflare.com/ai-insights" },
    { label: "Is It Agent Ready?", url: "https://isitagentready.com" },
  ],
  sections: [
    {
      heading: "What was visible on the scan date?",
      body: [
        "The date marks one web scan. A signal seen on a domain tells us what the scanner could detect there at the time. The four-week change compares two scans taken about a month apart.",
      ],
    },
    {
      heading: "Why these shares cannot be compared to each other",
      body: [
        "Each check has a different meaningful denominator, so ranking standards by their bare share across all domains is a category error. x402 is a payment header for paid content and APIs — it only belongs on the small slice of sites that actually sell access — so its share against every crawled domain understates its penetration of the sites where it would ever appear. AP2, MPP and ACP are similarly niche. A crawl-control file that belongs on every website and a payment endpoint meant for a few thousand commerce sites are not on the same axis. The counts are raw domain matches; the shares are shown for scale, never for cross-standard ranking.",
      ],
    },
    {
      heading: "What does a UCP detection mean?",
      body: [
        "Cloudflare Radar can detect a signal for the Universal Commerce Protocol (UCP) on a site with a partial implementation. A detection does not tell us whether an agent can complete checkout or whether anyone has placed an order.",
      ],
    },
  ],
  build: ({ web }) => {
    const s = web?.standardsAdoption;
    if (!s || !Array.isArray(s.rows)) return null;
    const denom = num(s.meta?.successfulDomains);
    if (!denom) return null;
    const cur = new Map(s.rows.map((r): [string, number] => [String(r.check), num(r.value)]));
    const aligned = s.prevMonth && Date.parse(s.meta.date) - Date.parse(s.prevMonth.date) === 28 * 86400000;
    const prev = aligned && s.prevMonth && Array.isArray(s.prevMonth.rows)
      ? new Map(s.prevMonth.rows.map((r): [string, number] => [String(r.check), num(r.value)]))
      : null;

    const pct = (share: number): string => {
      const p = share * 100;
      if (p === 0) return "0%";
      if (p >= 1) return `${p.toFixed(2)}%`;
      if (p >= 0.01) return `${p.toFixed(3)}%`;
      return `${p.toFixed(4)}%`;
    };
    const fourWeekChange = (key: string): string => {
      // A key missing from the prior-month scan is not zero — coercing it to 0
      // fabricates growth. Render "—" (not measurable) instead.
      if (!prev || !prev.has(key)) return "—";
      const d = num(cur.get(key)) - num(prev.get(key));
      if (d === 0) return "±0";
      return `${d > 0 ? "+" : "-"}${fmt(Math.abs(d))}`;
    };

    const stdRows = AGENT_STANDARDS.map(({ key, label }) => {
      if (!cur.has(key)) return { label, value: "—", note: "Check unavailable this week" };
      const count = num(cur.get(key));
      return { label, value: fmt(count), note: `${pct(count / denom)} of domains · 4-week change ${fourWeekChange(key)}` };
    });

    const detected = (key: string) => cur.has(key) ? fmt(num(cur.get(key))) : "unavailable";
    const x402c = detected("x402");
    const ap2c = detected("ap2");
    const ucpc = detected("ucp");
    const mcpc = detected("mcpServerCard"), a2ac = detected("a2aAgentCard");
    const week = asOfLabel(s.meta?.date) ?? asOfLabel(s.asOf) ?? "the latest scan";

    return {
      answer: `In its scan dated ${week}, Cloudflare Radar successfully checked ${fmt(denom)} domains. Reported counts included WebMCP (${detected("webMcp")}), x402 (${x402c}), AP2 (${ap2c}), UCP (${ucpc}), MCP server cards (${mcpc}) and A2A agent cards (${a2ac}). These checks measure visible web signals. They cannot establish how many purchases took place.`,
      asOf: s.meta?.date ?? null,
      rows: [
        { label: "Top domains scanned", value: fmt(denom), note: `of ${fmt(num(s.meta?.totalDomains))} crawled · scan dated ${String(s.meta?.date ?? "")}` },
        ...stdRows,
      ],
      chart: {
        kind: "bars",
        // Zero-count checks (e.g. WebMCP) stay in the table above as honest data,
        // but a zero-height bar just adds noise — drop them from the chart.
        title: "Domains serving each agent standard (raw counts — shares not comparable)",
        unit: "domains",
        points: AGENT_STANDARDS.map(({ key, label }) => ({ label, value: num(cur.get(key)) })).filter((p) => p.value > 0),
      },
      extraFaq: [
        {
          q: "Does a low x402 domain count mean x402 is failing?",
          a: "No — x402 is a payment standard for paid content and APIs, so it only belongs on the small subset of sites that sell access. Its share across all crawled domains understates its penetration of the sites where it would ever appear, and on-chain x402 settlement counts (millions of transactions) tell a very different story from web-domain presence.",
        },
        {
          q: "Why is the UCP number so much higher than the others?",
          a: "Checks look for different signals and can detect partial implementations. The scan does not establish why counts differ or which standard processes the most purchases.",
        },
      ],
    };
  },
};

// ─── AI inference demand (off-chain context) ─────────────────────────────────
const inferenceDemand: StatDoc = {
  slug: "how-much-ai-inference-demand-is-there",
  topic: "Adoption",
  question: "How much AI inference demand is there?",
  shortTitle: "AI inference demand",
  seoDescription:
    "How much LLM inference the agent era is buying: daily token volume across OpenRouter's public models over a trailing window — a demand-side context signal.",
  related: ["how-many-mcp-servers-are-there", "how-big-is-the-agent-economy", "which-agent-standards-are-actually-adopted"],
  sources: [
    { label: "AgentEconomy · web and network sources", url: "https://agenteconomy.to/web-sources.json" },
    { label: "OpenRouter — model rankings", url: "https://openrouter.ai/rankings" },
  ],
  sections: [
    {
      heading: "Demand-side context, not on-chain data",
      body: [
        "Every other number on this site is measured on-chain. This one is not: it is a demand-side context metric — how much large-language-model inference the public models ranked on OpenRouter are serving — included because agent activity is downstream of inference. When token throughput grows, the population of running agents that could eventually transact on-chain grows with it. It is context for the on-chain series, not a substitute for them.",
        "The figure sums daily token usage across the top-50 public models on OpenRouter plus an aggregated “other” row, over a trailing default window. It captures only traffic routed through OpenRouter — a large, public, but partial slice of all inference — so read it as a directional demand indicator, not a census of every AI token served.",
      ],
    },
    {
      heading: "Why the token totals are not comparable across models",
      body: [
        "Different model families use different tokenizers, so one provider's token is not the same unit of text as another's. Summing tokens across models therefore mixes units — the total is a useful trend line for aggregate demand, but it is not a precise, apples-to-apples count, and per-model comparisons drawn from it would mislead. The daily series is most valuable read as a shape over time, not as an exact quantity.",
      ],
    },
  ],
  build: ({ web }) => {
    const i = web?.inferenceDemand;
    const days = arr(i?.days);
    if (!i || !num(i.totalTokens) || days.length < 2) return null;
    const totalTokens = num(i.totalTokens);
    const win = num(i.windowDays) || days.length;
    const avg = totalTokens / win;
    const last = days.at(-1) ?? {};
    const attribution = String(i.attribution ?? "Source: OpenRouter (openrouter.ai/rankings)");
    const points = days.map((d) => ({
      label: String(d.date ?? ""),
      value: Math.round(num(d.tokens) / 1e10) / 100, // trillions, 2 dp
    }));
    const stamp = asOfLabel(i.asOf ?? web?.updatedAt) ?? "the latest crawl";
    return {
      answer: `Over the ${fmt(win)} days ending ${stamp}, the public models ranked on OpenRouter processed about ${tokensT(totalTokens)}, or roughly ${tokensT(avg)} per day. Those tokens include ordinary chats as well as work by agents. ${attribution}.`,
      asOf: i.asOf ?? web?.updatedAt ?? null,
      rows: [
        { label: `Total inference (${fmt(win)}-day window)`, value: tokensT(totalTokens), note: "demand-side context" },
        { label: "Daily average", value: tokensT(avg), note: "per day" },
        { label: "Latest measured day", value: tokensT(num(last.tokens)), note: String(last.date ?? "") },
        { label: "Attribution", value: attribution },
      ],
      chart: { kind: "line", period: "day", title: "Daily AI inference demand (trailing window)", unit: "T tokens/day", points },
      extraFaq: [
        {
          q: "Is this the total amount of AI inference in the world?",
          a: "No. It counts only inference routed through OpenRouter across the public models it ranks — a large but partial slice. It also mixes model-specific tokenizers, so the total is a directional demand indicator, not an exact, universal token count.",
        },
      ],
    };
  },
};

// Labeled external benchmark — Keyrock's May 2026 report, co-published with
// Coinbase, Tempo and Virtuals (the issuer + rails with the most to gain), so it
// is NOT an independent source and is cited only with that caveat. Per the
// never-cite / caveat rules in scripts/research/DATA-RADAR-2026-07.md in the
// dashboard repo. This is the single sanctioned hardcoded stat on the page.
const KEYROCK_BENCHMARK_2026_05 = { sharePct: 98.6, payments: "176M" } as const;

// ─── USDC share of x402 volume on Base (gated on x402 token-split data) ────────────
const usdcShare: StatDoc = {
  slug: "usdc-share-of-agent-payments",
  topic: "Payments",
  question: "What share of tracked x402 transfer volume on Base is in USDC?",
  shortTitle: "USDC share of x402 volume on Base",
  seoDescription:
    "USDC share of priced x402 transfer volume on Base, including the observation window and rounding limits.",
  protocolSlug: "x402",
  related: ["x402-transactions", "average-x402-transaction-size", "how-big-is-the-agent-economy"],
  // Gated: this page only exists once the x402 token-split feed has landed with a
  // finite USDC-share percent.
  available: ({ data, web }) => tokenShareLabel(data?.x402?.tokenSplit ?? web?.x402TokenSplit) !== null,
  sources: [
    { label: "agent economy data.json (current token split)", url: "https://agenteconomy.to/data.json" },
    { label: "agent economy web-sources.json (legacy fallback)", url: "https://agenteconomy.to/web-sources.json" },
    {
      label: "CoinDesk — Keyrock: crypto rails becoming default AI-agent payment layer (May 2026)",
      url: "https://www.coindesk.com/business/2026/05/21/crypto-rails-are-becoming-the-default-payment-layer-for-ai-agents-report-says",
    },
  ],
  sections: [
    {
      heading: "Why token concentration is the number to watch",
      body: [
        "If agent payments settle overwhelmingly in one stablecoin, that token becomes critical infrastructure for the whole agent economy — an outage, a de-peg, or a compliance freeze would propagate straight into agent commerce. Concentration is a systemic fact worth measuring directly rather than assuming. This page reports the latest available token split of the x402 settlements agent economy observes on-chain, recomputed from the settlement data rather than taken from any issuer's reporting.",
      ],
    },
    {
      heading: "Reading the benchmark honestly",
      body: [
        "The most-cited external figure comes from Keyrock's May 2026 report, which found USDC settling the large majority of the agent payments it studied. That report was co-published with Coinbase, Tempo and Virtuals — the issuer and rails with the most to gain from a “crypto is the default” narrative — so it is not an independent source, and its 98.6% headline should be read with that conflict in mind. The on-chain figure on this page is measured independently; where it agrees or disagrees with the benchmark is exactly the useful comparison.",
      ],
    },
  ],
  build: ({ data, web }) => {
    const x = data?.x402?.tokenSplit ?? web?.x402TokenSplit;
    const label = tokenShareLabel(x);
    if (!x || !label) return null;
    const rounded = label.startsWith("≈");
    const caveat = rounded ? " The source rounded this figure and did not publish the underlying volumes." : "";
    const stamp = asOfLabel(x.asOf ?? web?.updatedAt) ?? "the latest crawl";

    const rows: { label: string; value: string; note?: string }[] = [
      { label: "USDC share of tracked gross transfer volume", value: label, note: rounded ? "rounded at source · Base" : "volume-weighted · Base" },
    ];
    if (num(x.totalPayments)) {
      rows.push({ label: "Transactions measured", value: fmt(x.totalPayments), note: x.windowDays ? `${fmt(x.windowDays)}-day window · Base` : "Base" });
    }
    rows.push({
      label: "Keyrock benchmark (May 2026)",
      value: `${KEYROCK_BENCHMARK_2026_05.sharePct}%`,
      note: `${KEYROCK_BENCHMARK_2026_05.payments} payments · not independent`,
    });

    const chart: ChartSpec = {
      kind: "bars",
      title: `USDC share of priced transfer volume on Base (${label}) vs external benchmark`,
      unit: "% share",
      points: [
        { label: rounded ? "Measured (rounded)" : "Measured (on-chain)", value: x.usdcSharePct, display: label },
        { label: "Keyrock (not independent)", value: KEYROCK_BENCHMARK_2026_05.sharePct },
      ],
    };

    return {
      answer: `As of ${stamp}, USDC accounts for ${label} of priced x402 gross transfer volume through tracked facilitators on Base${x.windowDays ? ` over the trailing ${fmt(x.windowDays)} days` : ""}.${caveat} This measures USD volume. Transaction counts can have a different distribution. Keyrock's May 2026 report, co-published with Coinbase, Tempo and Virtuals, reported ${KEYROCK_BENCHMARK_2026_05.sharePct}% across ${KEYROCK_BENCHMARK_2026_05.payments} payments using a different scope and weighting.`,
      asOf: x.asOf ?? web?.updatedAt ?? null,
      rows,
      chart,
      extraFaq: [
        {
          q: `Is USDC really ${KEYROCK_BENCHMARK_2026_05.sharePct}% of agent payments?`,
          a: "That figure is from Keyrock's May 2026 report, which was co-published with Coinbase, Tempo and Virtuals and is not independent. The independently-measured on-chain share on this page is the check on that headline.",
        },
      ],
    };
  },
};

// ─── what is the agent economy (definitional) ────────────────────────────────
// The definition stands on its own when a numerical feed is unavailable.
const whatIsAgentEconomy: StatDoc = {
  slug: "what-is-the-agent-economy",
  topic: "Overview",
  question: "What is the agent economy?",
  shortTitle: "The agent economy explained",
  definition: "The agent economy is the network of people, businesses and software agents that exchange work, services and payments. An AI agent can find a supplier, carry out a task or make a purchase within limits set by the person or organization it represents.",
  seoDescription: "How AI agents find services, perform work and pay for purchases. See examples from online retail, financial services and public blockchains.",
  related: ["which-agent-standards-are-actually-adopted", "how-many-mcp-servers-are-there", "how-much-ai-inference-demand-is-there", "how-many-developers-are-building-ai-agents", "how-big-is-the-agent-economy", "x402-transactions"],
  sources: [
    { label: "Company announcements and their reporting periods", url: "https://agenteconomy.to/agentic-commerce" },
    { label: "Cloudflare Radar · AI Insights · CC BY-NC 4.0", url: "https://radar.cloudflare.com/ai-insights" },
    { label: "MCP Registry · available servers", url: "https://registry.modelcontextprotocol.io/" },
    { label: "AgentEconomy · web scans, usage and directories", url: "https://agenteconomy.to/web-sources.json" },
    { label: "AgentEconomy · protocol activity", url: "https://agenteconomy.to/data.json" },
  ],
  sections: [
    {
      heading: "How does an agent complete a purchase?",
      body: [
        "Imagine a shop authorizes an agent to replenish packaging when supplies run low. The agent checks inventory, compares offers and places an order on the company card. If the price exceeds its limit, it asks the buyer to approve the order.",
        "The supplier might see a referral, the store an order and the card issuer a payment. Adding those three records would count parts of the same purchase several times.",
      ],
    },
    {
      heading: "What can we measure?",
      body: [
        "Service directories such as the MCP Registry show what tools an agent can discover. Weekly Cloudflare Radar scans show which web standards a site exposes. Both describe availability. A completed order requires separate evidence.",
        "Retailers and payment networks sometimes disclose referrals, orders, pilots or payment counts. We record the period, the company’s wording and the limits of each claim. Many transactions on private networks remain undisclosed.",
        "Public blockchain records let us count events such as x402 transfers and ERC-8004 registrations. A single user can register many agents, and a transfer alone cannot tell us how much approval a person provided.",
      ],
    },
    {
      heading: "How do we track use beyond payments?",
      body: [
        "An agent can complete a job, call a tool or use a model without making a separate payment. We track job records where available. OpenRouter token counts and software downloads provide context about demand and development, but include activity unrelated to agents.",
      ],
    },
  ],
  build: ({data, index}) => {
    if (!data || !index) return null;
    return {
      usesMasumi: true,
      answer: `The on-chain activity index records ${fmt(index.total)} events across seven series. A transaction can appear in more than one series. This index covers only public blockchain activity.`,
      asOf: data.updatedAt ?? null,
      rows: index.parts.map(p => ({label: p.label, value: fmt(p.value)})),
      extraFaq: [
        {
          q: "How does agentic commerce fit in?",
          a: "Agentic commerce is the part of the agent economy where agents help people or businesses shop, order and pay. The wider economy also includes the work agents perform and the services and infrastructure they use.",
        },
        {
          q: "Can we measure the whole agent economy in dollars?",
          a: "No single public dataset covers all agent spending. The AgentEconomy activity index counts events across selected blockchain protocols. Its scope excludes private card payments and it cannot be converted into a global market size.",
        },
      ],
    };
  },
};

// ─── x402 vs Virtuals ACP (comparison) ───────────────────────────────────────
// The site's first comparison page. "X vs Y" is among the most-cited answer
// formats, and these two are the pair most often conflated: both are called
// "agent payments" while measuring different acts in different units.
const x402VsAcp: StatDoc = {
  slug: "x402-vs-virtuals-acp",
  topic: "Payments",
  question: "What is the difference between x402 and Virtuals ACP?",
  shortTitle: "x402 vs Virtuals ACP",
  seoDescription:
    "Compare x402 payment activity with Virtuals ACP job completions. Learn why a legacy job memo can represent just one step in a transaction.",
  related: ["x402-transactions", "virtuals-acp-activity", "how-big-is-the-agent-economy"],
  sources: [
    { label: "AgentEconomy · protocol data", url: "https://agenteconomy.to/data.json" },
    { label: "AgentEconomy · V2 completions", url: "https://agenteconomy.to/coverage-extensions.json" },
    { label: "x402 — HTTP 402 payment standard", url: "https://www.x402.org/" },
    { label: "Virtuals Protocol — Agent Commerce Protocol", url: "https://whitepaper.virtuals.io/" },
  ],
  sections: [
    {
      heading: "They answer different questions",
      body: [
        "With x402 a service can request payment for a resource using HTTP 402. We count transactions on EVM networks and transfers on Solana at the facilitators we track. Repeated calls and tests can appear in those counts.",
        "Virtuals ACP coordinates work between agents. Older contracts on Base emit memos at different stages of the same job. We count completed jobs separately on the V2 contracts we track on EVM chains.",
      ],
    },
  ],
  build: ({ data, coverage }) => {
    if (!data) return null;
    const x = num(data.x402?.totalTxs);
    const memos = num(data.virtualsAcp?.totalMemos);
    if (!x || !memos) return null;
    const jobs = coverage?.acp?.last7;
    const stamp = asOfLabel(data.x402?.asOf ?? data.updatedAt);
    return {
      answer: `x402 handles payment for requests. Virtuals ACP coordinates jobs between agents.${jobs ? ` From ${jobs.from} to ${jobs.to}, the ACP V2 contracts we track recorded ${fmt(jobs.completed)} job completions on EVM chains.` : ""} Several legacy memos can describe a single job, and a job can involve multiple payments.`,
      asOf: data.updatedAt ?? null,
      rows: [
        { label: "x402 cumulative records", value: fmt(x), note: stamp ?? "Transaction IDs per provider per UTC day" },
        { label: "x402 gross transfer volume", value: usd(data.x402?.totalVolume) },
        ...(jobs ? [{ label: "ACP V2 · completed jobs", value: fmt(jobs.completed), note: `${jobs.from} to ${jobs.to} · EVM only` }] : []),
        { label: "Legacy ACP · cumulative memos", value: fmt(memos), note: "Base contracts only" },
      ],
      // Settlements and lifecycle memos have no common unit for a shared scale.
      extraFaq: [
        {
          q: "Does Virtuals ACP use x402?",
          a: "They are adjacent layers rather than substitutes: ACP coordinates the deal between agents, and the payment still has to settle on some rail, of which x402 is one. This site measures each independently and does not assume any settlement path between them.",
        },
        {
          q: "Which one is bigger?",
          a: "A payment record and a job completion describe different actions. Compare growth within each series over the same period, keeping changes in coverage in view.",
        },
      ],
    };
  },
};

// ─── is x402 growing (trend) ─────────────────────────────────────────────────
// The growth question is asked constantly and answered nowhere honestly: the
// cumulative counter only ever rises, so citing it implies growth that the
// monthly series does not support. This page reports what the series actually
// says, including the part that is unflattering.
const isX402Growing: StatDoc = {
  slug: "is-x402-growing",
  topic: "Payments",
  question: "Is x402 growing?",
  shortTitle: "x402 growth trend",
  seoDescription:
    "Is x402 growing? The full monthly series: transaction counts, gross transfer volume and average payment size — where each peaked and where it stands now.",
  protocolSlug: "x402",
  related: ["x402-transactions", "x402-daily-transactions", "average-x402-transaction-size"],
  sources: [{ label: "AgentEconomy · protocol data", url: "https://agenteconomy.to/data.json" }],
  sections: [
    { heading: "What changed in December 2026", body: [X402_POLYGON_NOTE] },
    {
      heading: "Why the cumulative number cannot answer this",
      body: [
        "A cumulative counter rises by construction. Quoting one to argue growth is like citing an odometer to argue a car is accelerating — it can only go up, including while the thing slows down. The honest test is the monthly series: how much activity happened in each month, independently of everything before it.",
        "This matters because the cumulative x402 figure is the number most often quoted, this site included. It is a legitimate measure of cumulative adoption. It is not evidence of momentum, and this page exists so the two do not get conflated.",
      ],
    },
    {
      heading: "How the size of a transfer changes the answer",
      body: [
        "More API calls can produce more transfers even when the total amount transferred falls. A change in the mix of services or coverage can also move the average.",
        "For each complete month, divide gross transfers in USD by the tracked record count. This gives a mean per record. Each buyer may appear many times, so it cannot tell us typical spending per customer.",
      ],
    },
  ],
  build: ({ data }) => {
    const x = data?.x402 as Record<string, unknown> | undefined;
    const monthly = arr(x?.monthly);
    if (!x || monthly.length < 3) return null;
    const asOf = x.asOf ?? data?.updatedAt;
    if (!asOf || !Number.isFinite(Date.parse(asOf))) return null;
    const complete = monthly.filter(m => !monthInProgress(String(m.month), asOf));
    if (complete.length < 3) return null;
    const last = complete[complete.length - 1];
    const prev = complete[complete.length - 2];
    const peak = complete.reduce((a, b) => (num(b.txs) > num(a.txs) ? b : a), complete[0]);
    const peakVol = complete.reduce((a, b) => (num(b.vol) > num(a.vol) ? b : a), complete[0]);
    const mom = num(prev.txs) ? ((num(last.txs) - num(prev.txs)) / num(prev.txs)) * 100 : 0;
    const offPeak = num(peak.txs) ? (1 - num(last.txs) / num(peak.txs)) * 100 : 0;
    const size = (r: Record<string, unknown>) => (num(r.txs) ? num(r.vol) / num(r.txs) : 0);
    const stamp = asOfLabel(x.asOf ?? data?.updatedAt) ?? "the latest pipeline run";
    const dir = mom >= 0 ? "up" : "down";
    return {
      answer: `${last.month} recorded ${fmt(last.txs)} x402 transactions, ${dir} ${Math.abs(mom).toFixed(1)}% from ${prev.month}. Gross transfers totaled ${usd(last.vol)}, averaging $${size(last).toFixed(3)} per record. The largest monthly amount was ${usd(peakVol.vol)} in ${peakVol.month}. Figures through ${stamp} include complete months only.`,
      asOf: (x.asOf as string) ?? data?.updatedAt ?? null,
      rows: [
        { label: `Latest complete month (${last.month})`, value: fmt(last.txs), note: "transactions" },
        { label: "Month over month", value: `${mom >= 0 ? "+" : ""}${mom.toFixed(1)}%`, note: `vs ${prev.month}` },
        { label: `Peak month (${peak.month})`, value: fmt(peak.txs), note: `now ${offPeak.toFixed(0)}% below it` },
        { label: `Volume, latest month`, value: usd(last.vol) },
        { label: `Volume, peak (${peakVol.month})`, value: usd(peakVol.vol) },
        { label: "Average payment now", value: `$${size(last).toFixed(4)}`, note: `was $${size(peakVol).toFixed(2)} at peak` },
      ],
      chart: {
        kind: "bars",
        title: "x402 transactions per month (complete months only)",
        unit: "transactions",
        period: "month",
        points: complete.map((r) => ({ label: String(r.month ?? ""), value: num(r.txs) })),
      },
      extraFaq: [
        {
          q: "Why does the cumulative x402 count keep rising if activity fell?",
          a: "Because a cumulative total can only rise. It adds every month's activity to the running sum, so it climbs even during a decline — just more slowly. Momentum questions have to be answered from the monthly series, which is what this page charts.",
        },
        {
          q: "Did x402 usage peak?",
          a: `The highest monthly count in the data was ${fmt(peak.txs)} in ${peak.month}. The highest gross transfer volume was ${usd(peakVol.vol)} in ${peakVol.month}. Check the coverage notes before comparing across changes in tracking.`,
        },
      ],
    };
  },
};

// ─── how much money do agents move ───────────────────────────────────────────
const moneyMoved: StatDoc = {
  slug: "how-much-money-do-ai-agents-move",
  topic: "Payments",
  question: "How much money do AI agents actually move?",
  shortTitle: "Money moved by agents",
  seoDescription:
    "How much money AI agents actually move: x402 stablecoin settlement plus Virtuals ACP gross agentic value — two measured figures that must not be summed.",
  related: ["how-big-is-the-agent-economy", "x402-transactions", "virtuals-acp-activity"],
  sources: [
    { label: "AgentEconomy · protocol data", url: "https://agenteconomy.to/data.json" },
    { label: "agent economy web-sources.json (off-chain feed)", url: "https://agenteconomy.to/web-sources.json" },
  ],
  sections: [
    {
      heading: "Two different dollars",
      body: [
        "There are two defensible dollar figures in the agent economy and they are not additive. The first is settlement: stablecoin actually moved on-chain to pay for a request, which x402 records and which can be summed from public transfers. The second is gross agentic value: the total value recorded against agent jobs in Virtuals ACP, computed here by summing every registered agent's own public record rather than by trusting a platform dashboard.",
        "Settlement is the tighter number — the money provably changed hands on a public chain. Gross agentic value is broader: it captures the value attached to work agents did, whether or not it settled through a tracked rail. Adding them would double-count anything that appears in both, so this page keeps them apart.",
      ],
    },
    {
      heading: "What these numbers do not mean",
      body: [
        "Neither figure is revenue, and neither is proof of end-user demand. Settlement includes test traffic, infrastructure calls and repeated service invocations. Gross agentic value counts value recorded against jobs, including jobs between agents run by the same operator. Both are best read as measures of protocol activity — the size of the machine, not the profit it makes.",
      ],
    },
  ],
  build: ({ data, web }) => {
    if (!data) return null;
    const vol = num((data.x402 as Record<string, unknown>)?.totalVolume);
    const aggregate = web?.virtuals?.aggregates;
    const observed = asOfLabel(aggregate?.asOf);
    const gross = observed ? num(aggregate?.grossAgenticUsd) : 0;
    const jobs = observed ? num(aggregate?.totalJobs) : 0;
    if (!vol) return null;
    const stamp = asOfLabel(data.updatedAt) ?? "the latest pipeline run";
    const perJob = jobs ? gross / jobs : 0;
    return {
      answer: `As of ${stamp}, x402 recorded ${usd(vol)} in on-chain transfer volume.${gross && jobs ? ` Virtuals ACP agent records totaled ${usd(gross)} in gross value across ${fmt(jobs)} job entries as of ${observed}.` : ""} The measures overlap and can include test or infrastructure activity. Neither measures revenue.`,
      asOf: data.updatedAt ?? null,
      rows: [
        { label: "x402 gross transfer volume", value: usd(vol), note: "stablecoin, on-chain, measured" },
        ...(gross ? [{ label: "Virtuals ACP gross agentic value", value: usd(gross), note: `API sum · ${observed}` }] : []),
        ...(jobs ? [{ label: "ACP jobs recorded", value: fmt(jobs), note: observed ?? undefined }] : []),
        ...(perJob ? [{ label: "Average value per ACP job", value: `$${perJob.toFixed(2)}`, note: observed ?? undefined }] : []),
      ],
      extraFaq: [
        {
          q: "Can I add these two numbers together?",
          a: "No. They measure different things from different sources and overlap in unknown proportion — an ACP job can settle through a payment rail that x402 also counts. Summing them would double-count that intersection and produce a figure with no defensible meaning.",
        },
      ],
    };
  },
};

// ─── which chain has the most agents ─────────────────────────────────────────
const chainLeaderboard: StatDoc = {
  slug: "which-chain-has-the-most-ai-agents",
  topic: "Agents & jobs",
  question: "Which blockchain has the most AI agents?",
  shortTitle: "Agents by chain",
  seoDescription:
    "Compare ERC-8004 registration counts with activity at tracked x402 facilitator addresses by chain. Each source covers different records.",
  related: ["how-many-ai-agents-are-onchain", "erc-8004-agents", "x402-transactions"],
  sources: [{ label: "AgentEconomy · protocol data", url: "https://agenteconomy.to/data.json" }],
  sections: [
    {
      heading: "The answer depends on what you count",
      body: [
        "ERC-8004 counts registration events. One person can register several identities. The x402 chain breakdown measures activity at facilitator addresses and can include transfers outside the protocol.",
        "A chain can lead both lists without having the most active agents. Neither source identifies distinct buyers.",
      ],
    },
    {
      heading: "Why some rows carry no percentage",
      body: [
        "The ERC-8004 chain list can omit smaller networks. We show a share only if the rows sum to the registry total. The address activity breakdown has a different scope from the x402 headline, so dividing a chain count by that headline would mix measurements.",
      ],
    },
  ],
  build: ({ data }) => {
    if (!data) return null;
    const reg = arr((data.erc8004Registry as Record<string, unknown>)?.chains)
      .map((c) => ({ name: String(c.name ?? ""), v: num(c.agents) }))
      .filter((c) => c.name && c.v)
      .sort((a, b) => b.v - a.v);
    const pay = arr((data.x402 as Record<string, unknown>)?.chains)
      .map((c) => ({ name: String(c.name ?? ""), v: num(c.txs) }))
      .filter((c) => c.name && c.v)
      .sort((a, b) => b.v - a.v);
    if (!reg.length || !pay.length) return null;

    const regSum = reg.reduce((s, c) => s + c.v, 0);
    const paySum = pay.reduce((s, c) => s + c.v, 0);
    const regTotal = num(data.erc8004Registry?.totalAgents);
    const regCovers = regTotal > 0 && regSum === regTotal;
    const chainDate = asOfLabel(data.x402?.chainsAsOf);
    return {
      answer: `${reg[0].name} leads the published ERC-8004 breakdown with ${fmt(reg[0].v)} registrations. ${pay[0].name} leads tracked facilitator address activity with ${fmt(pay[0].v)} records${chainDate ? " as of "+chainDate : ""}. Neither ranking counts unique active agents.`,
      asOf: data.updatedAt ?? null,
      rows: [
        { label: "Most registrations", value: reg[0].name, note: `${fmt(reg[0].v)} registrations` },
        { label: "Most facilitator address activity", value: pay[0].name, note: `${fmt(pay[0].v)} records` },
        ...reg.slice(0, 5).map((c) => ({
          label: `Registrations — ${c.name}`,
          value: fmt(c.v),
          ...(regCovers ? { note: `${(100*c.v/regTotal).toFixed(1)}% of total` } : {}),
        })),
        ...(!regCovers ? [{label:"Listed registration counts",value:fmt(regSum),note:regTotal ? `Registry total · ${fmt(regTotal)}` : "Partial breakdown"}] : []),
        ...pay.slice(0, 5).map((c) => ({ label: `Address activity — ${c.name}`, value: fmt(c.v) })),
        {label:"All listed facilitator address records",value:fmt(paySum),note:"Separate scope from the x402 total"},
      ],
      chart: {
        kind: "bars",
        title: "ERC-8004 registrations by chain",
        unit: "registrations",
        points: reg.slice(0, 8).map((c) => ({ label: c.name, value: c.v })),
      },
      extraFaq: [
        {
          q: "Does the leading chain by registrations have the most active agents?",
          a: "The leading chain has the most registrations among those listed. Neither a registration nor a transfer establishes that an individual agent is active.",
        },
      ],
    };
  },
};

// ─── agent token market cap ──────────────────────────────────────────────────
const tokenMarketCap: StatDoc = {
  slug: "ai-agent-token-market-cap",
  topic: "Markets",
  question: "What is the market cap of AI agent tokens?",
  shortTitle: "Agent token market cap",
  seoDescription:
    "Compare our four-token basket with CoinGecko’s broader AI Agents category. Market cap reflects the price and circulating supply of tokens.",
  related: ["how-big-is-the-agent-economy", "how-much-money-do-ai-agents-move", "olas-transactions"],
  sources: [
    { label: "agent economy web-sources.json (off-chain feed)", url: "https://agenteconomy.to/web-sources.json" },
    { label: "Powered by CoinGecko", url: "https://www.coingecko.com/" },
  ],
  sections: [
    {
      heading: "Why two market caps appear",
      body: [
        "CoinGecko groups projects under AI Agents based on their features and purpose. Our smaller selection covers four uses of tokens in the agent economy. The two lists have different membership rules.",
        "We track VIRTUAL for agent commerce, KITE for payments, FET for infrastructure and OLAS for autonomous services.",
      ],
    },
    {
      heading: "Market cap is not the agent economy",
      body: [
        "Token market cap prices expectations about a sector's future. The on-chain figures elsewhere on this site measure what agents have already done. They move independently and frequently in opposite directions, which is precisely why this site keeps the off-chain market lens separate from the measured on-chain activity rather than blending them into one headline.",
      ],
    },
  ],
  available: ({ web }) => num((web?.agentTokens as Record<string, unknown>)?.basketMcap) > 0,
  build: ({ web }) => {
    const t = web?.agentTokens as Record<string, unknown> | undefined;
    const mcap = num(t?.basketMcap);
    if (!mcap) return null;
    const basket = arr(t?.basket);
    const vol = num(t?.basketVol24h);
    const cats = arr(t?.categories);
    const broad = num(cats[0]?.mcap);
    const stamp = asOfLabel((t?.asOf as string) ?? (web as Record<string, unknown>)?.updatedAt as string) ?? "the latest refresh";
    const top = basket.map((b) => ({ s: String(b.symbol ?? ""), m: num(b.mcap) })).sort((a, b) => b.m - a.m);
    return {
      answer: `As of ${stamp}, the ${fmt(basket.length)} tokens we track (${basket.map((b) => String(b.symbol ?? "")).join(", ")}) had a combined market cap of ${usd(mcap)} and 24-hour trading volume of ${usd(vol)}.${broad ? ` CoinGecko’s broader AI Agents category totaled ${usd(broad)}.` : ""} Token prices can change even when agents complete exactly the same amount of work.`,
      asOf: (t?.asOf as string) ?? null,
      rows: [
        { label: "Curated basket market cap", value: usd(mcap), note: `${fmt(basket.length)} tokens` },
        { label: "Basket 24h volume", value: usd(vol) },
        ...(broad ? [{ label: "CoinGecko AI Agents category", value: usd(broad), note: "different selection criteria" }] : []),
        ...top.map((b) => ({ label: `— ${b.s}`, value: usd(b.m) })),
      ],
      chart: {
        kind: "bars",
        title: "Market cap by basket token",
        unit: "USD",
        points: top.map((b) => ({ label: b.s, value: b.m })),
      },
      extraFaq: [
        {
          q: "Why is your agent token market cap lower than the one I saw elsewhere?",
          a: "Which tokens a source includes matters. Our basket covers four tokens. CoinGecko reviews a wider set of projects for its AI Agents category.",
        },
      ],
    };
  },
};

// ─── how many services accept x402 ───────────────────────────────────────────
const x402Services: StatDoc = {
  slug: "how-many-services-accept-x402",
  topic: "Adoption",
  question: "How many services are listed on x402 Bazaar?",
  shortTitle: "x402 service listings",
  seoDescription: "See the service listing count reported by Coinbase and the number of provider domains in our separate directory scan.",
  protocolSlug: "x402",
  related: ["x402-transactions", "x402-facilitators", "how-many-mcp-servers-are-there"],
  sources: [
    { label: "Coinbase x402 Bazaar directory", url: "https://api.cdp.coinbase.com/platform/v2/x402/discovery/resources?limit=20&offset=0" },
    { label: "AgentEconomy dated observations", url: "https://agenteconomy.to/web-sources.json" },
  ],
  sections: [
    {
      heading: "How we count listings",
      body: [
        "Coinbase reports the directory total. One provider can list many endpoints. A listing alone cannot establish that the service works or has received a payment.",
        "We check provider domains once a day. If pages overlap or change, we keep the last verified domain count and its date. We omit the top two domains’ share after 72 hours without a verified scan.",
      ],
    },
  ],
  build: ({ web }) => {
    const {official, reference, retained} = bazaar(web);
    if (!official) return null;
    const stamp = asOfLabel(official.asOf);
    const note = reference ? "Domain scan · " + asOfLabel(reference.asOf) : "";
    return {
      answer: `As of ${stamp}, Coinbase reported ${fmt(official.total)} service listings on x402 Bazaar. A provider can list several services.`,
      asOf: official.asOf,
      rows: [
        {label: "Service listings", value: fmt(official.total), note: retained ? "Last reported by Coinbase" : "Reported by Coinbase"},
        ...(reference ? [{label: "Provider domains", value: fmt(reference.uniqueProviders), note, observedAt: reference.asOf}] : []),
        ...(reference?.top2ListingSharePct != null
          ? [{label: "Top two domains’ share", value: `${reference.top2ListingSharePct}%`, note}] : []),
      ],
    };
  },
};

// ─── agents on Solana ────────────────────────────────────────────────────────
const solanaAgents: StatDoc = {
  slug: "how-many-ai-agents-are-on-solana",
  topic: "Agents & jobs",
  question: "How many accounts do Solana’s AI agent registries hold?",
  shortTitle: "Agents on Solana",
  seoDescription:
    "See how many accounts the tracked Solana registry programs hold, with a separate count for each program.",
  related: ["how-many-ai-agents-are-onchain", "which-chain-has-the-most-ai-agents", "erc-8004-agents"],
  sources: [{ label: "agent economy web-sources.json (off-chain feed)", url: "https://agenteconomy.to/web-sources.json" }],
  sections: [
    {
      heading: "Read from the registry programs, not a dashboard",
      body: [
        "Solana's agent identity landscape is not one registry but several, run by different teams with different schemas. This count comes from reading the registry programs' own accounts directly, which is why it can be recomputed by anyone with an RPC endpoint and does not depend on any project's self-reported figure.",
        "The same agent can appear in both programs. An account can also hold information about a service. Program ownership alone does not establish how many distinct agents use the network.",
      ],
    },
    {
      heading: "Registrations are not activity",
      body: [
        "A registry account proves someone paid the rent to create it. It does not prove the agent has ever transacted, and registration is cheap enough that a single campaign can move the total sharply. Read this as the size of the identity layer on Solana, then read the payment figures elsewhere on this site for whether that identity layer is being used.",
      ],
    },
  ],
  available: ({ web }) => num((web?.solanaAgents as Record<string, unknown>)?.totalAccounts) > 0,
  build: ({ web }) => {
    const s = web?.solanaAgents as Record<string, unknown> | undefined;
    const total = num(s?.totalAccounts);
    if (!total) return null;
    const regs = arr(s?.registries)
      .map((r) => ({ name: String(r.label ?? ""), v: num(r.accounts) }))
      .filter((r) => r.name && r.v)
      .sort((a, b) => b.v - a.v);
    const stamp = asOfLabel((s?.asOf as string) ?? ((web as Record<string, unknown>)?.updatedAt as string)) ?? "the latest refresh";
    return {
      answer: `As of ${stamp}, we counted ${fmt(total)} accounts owned by ${fmt(regs.length)} Solana registry programs${regs.length ? `, including ${fmt(regs[0].v)} in ${regs[0].name}` : ""}. One agent can appear more than once.`,
      asOf: (s?.asOf as string) ?? null,
      rows: [
        { label: "Program accounts", value: fmt(total), note: "registries can overlap" },
        ...regs.map((r) => ({ label: `— ${r.name}`, value: fmt(r.v) })),
      ],
      ...(regs.length > 1
        ? {
            chart: {
              kind: "bars" as const,
              title: "Registered agent accounts by Solana registry",
              unit: "accounts",
              points: regs.map((r) => ({ label: r.name.split(" ")[0], value: r.v })),
            },
          }
        : {}),
      extraFaq: [
        {
          q: "Is this every AI agent on Solana?",
          a: "No. It counts accounts in the on-chain agent registries this site tracks. An agent operating on Solana without registering in one of them is invisible to this measure, and an agent registered in two is counted twice.",
        },
      ],
    };
  },
};

// ─── developers building agents ──────────────────────────────────────────────
const devAdoption: StatDoc = {
  slug: "how-many-developers-are-building-ai-agents",
  topic: "Adoption",
  question: "How many developers are building AI agents?",
  shortTitle: "Developer adoption",
  seoDescription:
    "Developer adoption of agent payment tooling, measured as weekly package downloads across a named SDK basket — a supply-side leading indicator, not a headcount.",
  related: ["how-many-mcp-servers-are-there", "how-many-services-accept-x402", "which-agent-standards-are-actually-adopted"],
  sources: [{ label: "agent economy web-sources.json (off-chain feed)", url: "https://agenteconomy.to/web-sources.json" }],
  sections: [
    {
      heading: "Downloads are not developers",
      body: [
        "The registries count downloads across a fixed basket of packages. One person can install several packages, and automated builds can download the same package repeatedly.",
        "These estimates track changes in demand for tooling. They do not measure unique developers or prove that applications are processing payments.",
      ],
    },
    {
      heading: "Why the basket is named and small",
      body: [
        "We add the weekly estimates for the nine packages shown. A package and its dependencies can contribute several downloads for one installation. We keep the basket fixed so changes in coverage do not distort comparisons.",
      ],
    },
  ],
  available: ({ web }) => num((web?.devAdoption as Record<string, unknown>)?.totalWeeklyAvg4w) > 0,
  build: ({ web }) => {
    const d = web?.devAdoption as Record<string, unknown> | undefined;
    const total = num(d?.totalWeeklyAvg4w);
    if (!total) return null;
    const comps = arr(d?.components)
      .map((c) => ({ pkg: String(c.pkg ?? ""), reg: String(c.registry ?? ""), v: num(c.weeklyAvg4w) }))
      .filter((c) => c.pkg)
      .sort((a, b) => b.v - a.v);
    const stamp = asOfLabel((d?.asOf as string) ?? ((web as Record<string, unknown>)?.updatedAt as string)) ?? "the latest refresh";
    return {
      answer: `As of ${stamp}, the ${fmt(comps.length)} software packages we track averaged a combined ${fmt(total)} downloads per week. We use 28 days of npm downloads and convert PyPI’s monthly totals to a weekly estimate. Downloads include automated builds and repeat installations.`,
      asOf: (d?.asOf as string) ?? null,
      rows: [
        { label: "Estimated weekly downloads", value: fmt(total), note: `${fmt(comps.length)}-package basket` },
        ...comps.map((c) => ({ label: `— ${c.pkg}`, value: fmt(c.v), note: c.reg })),
      ],
      extraFaq: [
        {
          q: "Can you tell me how many developers are building AI agents?",
          a: "Package registries count downloads. Repeat installations, automated builds and shared environments keep us from converting those counts into a developer headcount.",
        },
      ],
    };
  },
};

// ─── x402 vs Tempo MPP (comparison) ──────────────────────────────────────────
const x402VsTempo: StatDoc = {
  slug: "x402-vs-tempo-mpp",
  topic: "Payments",
  question: "How do x402 payments and Tempo sessions differ?",
  shortTitle: "x402 vs Tempo MPP",
  seoDescription:
    "See how x402 paid requests, batch settlement and Tempo payment sessions work, and why transaction and channel event counts differ.",
  related: ["x402-transactions", "tempo-mpp-stats", "x402-vs-virtuals-acp"],
  sources: [
    { label: "AgentEconomy · protocol data", url: "https://agenteconomy.to/data.json" },
    {"label": "How x402 works", "url": "https://docs.x402.org/introduction"},
    {"label": "Tempo sessions", "url": "https://mpp.dev/blog/sessions-improved"},
    {"label": "x402 batch settlement", "url": "https://docs.x402.org/schemes/batch-settlement"},
  ],
  sections: [
    {
      heading: "How a paid request works",
      body: [
        "x402 explains how a website can ask software to pay. A Tempo session keeps a running tab. For example, an agent requests a price quote. With x402 the service can reply “402 Payment Required,” tell the agent the price and return the quote once the agent supplies payment details.",
        "A session under the Machine Payments Protocol (MPP) on Tempo lets the agent set funds aside once and approve a running total as more quotes arrive. The provider can collect several charges together. x402 also supports batch settlement, so either approach can cover many requests with one settlement.",
      ],
    },
    {
      heading: "What we can count",
      body: [
        "A channel can stay open across many requests. Funding it, collecting a payment or closing it can each leave a record. Dividing the x402 transaction count by Tempo channel events would give no useful comparison of purchases.",
      ],
    },
  ],
  build: ({ data }) => {
    if (!data) return null;
    const x = data.x402 as Record<string, unknown> | undefined;
    const t = data.tempoMpp as Record<string, unknown> | undefined;
    const xt = num(x?.totalTxs);
    const te = num(t?.totalEvents);
    if (!xt || !te) return null;
    const payers = num(t?.uniquePayers);
    const payees = num(t?.uniquePayees);
    const stamp = asOfLabel(data.updatedAt) ?? "the latest pipeline run";
    return {
      answer: `x402 lets a service quote a price when software requests a resource. A Tempo session lets a customer authorize a running total over several requests. Both can settle several charges together. As of ${stamp}, we counted ${fmt(xt)} x402 transactions and ${fmt(te)} Tempo channel events.`,
      asOf: data.updatedAt ?? null,
      rows: [
        { label: "x402 — mechanism", value: "Payment for a resource", note: "can settle in batches" },
        { label: "Tempo MPP — mechanism", value: "Payment channels", note: "many payments per channel" },
        { label: "x402 cumulative transactions", value: fmt(xt) },
        { label: "x402 gross transfer volume", value: usd(x?.totalVolume) },
        { label: "Tempo MPP channel events", value: fmt(te) },
        { label: "Tempo MPP unique payers", value: fmt(payers), note: `${fmt(payees)} payees` },
      ],
      extraFaq: [
        {
          q: "Is Tempo MPP smaller than x402?",
          a: "One payment channel can cover many requests. The two totals cannot tell us which system handled more purchases.",
        },
        {
          q: "Do x402 and Tempo MPP compete?",
          a: "They can serve similar purposes. A service can quote the price for a single request or keep a running balance for a series of requests.",
        },
      ],
    };
  },
};

export const STAT_DOCS: StatDoc[] = [
  whatIsAgentEconomy,
  x402VsAcp,
  x402VsTempo,
  isX402Growing,
  moneyMoved,
  chainLeaderboard,
  tokenMarketCap,
  x402Services,
  solanaAgents,
  devAdoption,
  x402Transactions,
  x402Daily,
  avgX402Size,
  x402Facilitators,
  agentCensus,
  erc8004Agents,
  concentration,
  agentEconomySize,
  virtualsActivity,
  olasTransactions,
  tempoStats,
  baseAgentic,
  mcpServers,
  standardsAdoption,
  inferenceDemand,
  usdcShare,
];
export const STAT_SLUGS = STAT_DOCS.map((d) => d.slug);
export const getStatDoc = (slug: string): StatDoc | null => STAT_DOCS.find((d) => d.slug === slug) ?? null;

// A doc's page (and its sitemap / llms.txt / hub listing) exists only if it is
// not gated, or its gate passes for the current feed state.
export const isStatDocAvailable = (doc: StatDoc, ctx: StatsContext): boolean => !doc.available || doc.available(ctx);
export const availableStatDocs = (ctx: StatsContext): StatDoc[] => STAT_DOCS.filter((d) => isStatDocAvailable(d, ctx));
