import { AssistantAccess } from "@/components/AssistantAccess";
import { Endpoint } from "./Endpoint";
import { compilation, feedRights, radarInput, usage } from "@/lib/dataset-rights";
import { feeds } from "@/lib/feed-catalog";
import { pageMetadata, safeJsonLd, SITE_URL } from "@/lib/seo";
import type { Metadata } from "next";
import Link from "next/link";

import { ArrowRightIcon } from "@/components/icons/ArrowRightIcon";
import { FooterSection } from "@/components/landing/FooterSection";
import { HeaderSection } from "@/components/landing/HeaderSection";
import { formatEvents, getAgentData } from "@/lib/agent-data";
import { TRACKED_CHAINS_LABEL } from "@/lib/coverage";
import { PROTOCOL_SLUGS } from "@/lib/protocol-data";

export const metadata: Metadata = pageMetadata(
  "/data", "Agent Economy Data API | AgentEconomy",
  "Free JSON feeds and a read-only MCP server for company disclosures, standards adoption, model usage, developer tools and public blockchain activity.",
);

// Top-level shape of agenteconomy.to/data.json. Descriptions are the data fields
// each key holds — what each protocol *is* lives on its own page (linked via href).
const SCHEMA: { key: string; what: string; href?: string }[] = [
  { key: "x402", href: "/x402", what: "EVM transactions and Solana transfers through tracked x402 facilitators. Gross transfer volume includes repeated activity." },
  { key: "olas", href: "/olas", what: "Total transactions, a per-chain breakdown, and a weekly series." },
  { key: "virtualsAcp", href: "/virtuals-acp", what: "Legacy Base memos and senders. See coverage-extensions.json for separate ACP V2 job events on EVM chains." },
  { key: "erc8004Registry", href: "/erc-8004", what: "Registration events on tracked mainnets. One operator may register multiple identities." },
  { key: "baseAgentic", what: "Base transactions, split daily into consumer vs. infrastructure." },
  { key: "tempoMpp", href: "/tempo-mpp", what: "Channel events, unique payers and payees, a breakdown by type, and a daily series." },
  { key: "sources", what: "The Dune queries behind the data — name, author, and query ID for each." },
  { key: "updatedAt", what: "Timestamp of the last refresh." },
];

export default async function DataPage() {
  const data = await getAgentData();
  const events = formatEvents(data.totalEvents);
  const updated = data.updatedAt
    ? new Date(data.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : null;

  const catalog = {
    "@context": "https://schema.org",
    "@type": "DataCatalog",
    "@id": SITE_URL + "/data#catalog",
    name: "AgentEconomy public data",
    url: SITE_URL + "/data",
    publisher: { "@id": SITE_URL + "/#organization" },
    dataset: feeds.map(([file, description, name]) => ({
      "@type": "Dataset", "@id": SITE_URL + "/data#" + file, name, description,
      url: SITE_URL + "/" + file,
      ...compilation(feedRights[file]),
      ...(file === "web-sources.json" ? { isBasedOn: radarInput } : {}),
      ...(file === "data.json" && data.updatedAt ? {dateModified: data.updatedAt} : {}),
      distribution: { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: SITE_URL + "/" + file },
    })),
  };

  const STATS = [
    { value: events, label: "events across 7 series" },
    { value: String(PROTOCOL_SLUGS.length), label: "protocol guides" },
    { value: TRACKED_CHAINS_LABEL, label: "chains" },
    { value: data.grossVolumeUsd === null ? "—" : `${(data.grossVolumeUsd / 1e6).toFixed(1)}M`, label: "x402 gross transfer volume" },
  ];

  return (
    <>
      <HeaderSection />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(catalog) }} />
      <main id="overview" className="ae-route-page">
        {/* Hero */}
        <section className="ae-route-hero">
          <div>
            <div className="ae-route-kicker">/data</div>
            <h1>Data</h1>
            <p>
              Explore company disclosures, web adoption, model usage and protocol activity through free JSON feeds or the read-only MCP server.
            </p>
          </div>
          <Link href="/" className="ae-route-home-link">
            Back to home
            <ArrowRightIcon />
          </Link>
        </section>

        <AssistantAccess />

        {/* Live coverage stats */}
        <section className="mt-20 border-t border-[var(--line)] pt-12">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] mb-8">
            On-chain coverage{updated ? ` · updated ${updated}` : ""}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-10">
            {STATS.map((s) => (
              <div key={s.label}>
                <div className="text-[var(--ink)] font-medium text-[40px] leading-none tracking-tight tabular-nums">
                  {s.value}
                </div>
                <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--muted)] mt-3">{s.label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Access */}
        <section className="mt-24 border-t border-[var(--line)] pt-12">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] mb-3">Public feeds</div>
          <p className="font-display italic text-[var(--ink)] text-[26px] leading-snug max-w-3xl mb-8">
            All six feeds are free to read. <a className="text-[var(--green)] underline" href={usage}>Check source licenses before reuse.</a>
          </p>
          <div className="divide-y divide-[var(--line)]">
            {feeds.map(([file, summary]) => (
              <div key={file} className="grid gap-2 py-5 md:grid-cols-[270px_1fr]">
                <a className="font-mono text-[15px] text-[#006f49] hover:underline w-fit" href={"/" + file}>{file} ↗</a>
                <p className="text-[var(--muted)] text-[15px] leading-relaxed max-w-2xl">{summary} <a className="text-[var(--green)] hover:underline" aria-label={"Reuse terms for " + file} href={usage + "#" + feedRights[file]}>Reuse terms →</a></p>
              </div>
            ))}
          </div>
        </section>

        {/* What's inside */}
        <section className="mt-24 border-t border-[var(--line)] pt-12">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] mb-3">Inside data.json</div>
          <p className="font-display italic text-[var(--ink)] text-[26px] leading-snug max-w-3xl mb-12">
            Protocol records, Base activity, sources and the last refresh time.
          </p>
          <div className="flex flex-col">
            {SCHEMA.map((row) => (
              <div
                key={row.key}
                className="grid grid-cols-[1fr] md:grid-cols-[220px_1fr] gap-x-8 gap-y-1.5 py-5 border-t border-[var(--line)] first:border-t-0"
              >
                {row.href ? (
                  <Link href={row.href} className="font-mono text-[15px] text-[#006f49] hover:underline w-fit">
                    {row.key}
                  </Link>
                ) : (
                  <span className="font-mono text-[15px] text-[#006f49]">{row.key}</span>
                )}
                <p className="text-[var(--muted)] text-[14px] leading-relaxed max-w-2xl">{row.what}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="api" className="mt-16 scroll-mt-24 border-t border-[var(--line)] pt-12">
          <h2 className="text-2xl font-medium mb-4">Developer access</h2>
          <p className="max-w-3xl leading-relaxed mb-4">Use the same public data in another client or your own application.</p>
          <div className="grid gap-x-12 md:grid-cols-2 border-y border-[var(--line)]">
            <Endpoint label="MCP · Streamable HTTP" url={SITE_URL + "/api/mcp"} />
            <Endpoint label="OpenAPI 3.1" url={SITE_URL + "/openapi.json"} />
          </div>
          <h3 className="mt-8 font-medium text-lg">MCP tools</h3>
          <div className="divide-y divide-[var(--line)] mb-6">
            {[
              ["list_feeds", "Find the six public datasets and their source links."],
              ["get_statistic", "Omit the slug to see available questions. Try x402-transactions for a dated answer with sources."],
              ["get_monthly_report", "Ask for a published month such as 2026-11. The result includes its revision and any missing measures."],
              ["get_coverage", "Compare completed Virtuals jobs with jobs created or inspect ERC-8004 registration sources."],
              ["list_protocols", "Check what each protocol counts before comparing figures."],
              ["get_protocol", "Request one time series by slug. Use the latest complete observation for daily comparisons."],
              ["get_off_chain", "Use the standardsAdoption lens for weekly web scans. Each section can have a different date."],
              ["get_commerce_disclosures", "Find a company announcement and its reporting period."],
              ["get_data_freshness", "Check for stale sections or missing observations before quoting a number."],
            ].map(([tool, detail]) => (
              <div key={tool} className="grid gap-2 py-4 md:grid-cols-[270px_1fr]">
                <code className="text-[14px] break-all">{tool}</code>
                <p className="text-[var(--muted)] text-[15px] leading-relaxed">{detail}</p>
              </div>
            ))}
          </div>
          <nav aria-label="Data service resources" className="flex flex-wrap justify-between gap-4 text-sm text-[var(--green)]">
            <div className="flex flex-wrap gap-x-6 gap-y-3">
              <a href="/openapi.json">OpenAPI reference</a>
              <a href="/llms.txt">Source index</a>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-3">
              <a href="mailto:dora@dorajiang.com">Support</a>
              <a href="/data/privacy">Privacy</a>
              <a href="/data/terms">Terms</a>
            </div>
          </nav>
        </section>

        {/* Sources + CTA */}
        <section className="mt-24 border-t border-[var(--line)] pt-12 flex flex-col items-start gap-6">
          <p className="font-display italic text-[var(--ink)] text-[26px] leading-snug max-w-2xl">
            Each feed has its own dates and units. Check the methodology before combining figures.
          </p>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
            <a href="/data.json" className="ae-hero-cta">
              GET data.json
              <ArrowRightIcon />
            </a>
            <Link
              href="/methodology"
              className="font-mono text-[13px] uppercase tracking-[0.16em] text-[var(--muted)] hover:text-[var(--green)] transition"
            >
              Read the methodology →
            </Link>
          </div>
        </section>
      </main>
      <FooterSection />
    </>
  );
}
