import type { Metadata } from "next";
import Link from "next/link";

import { ArrowRightIcon } from "@/components/icons/ArrowRightIcon";
import { FooterSection } from "@/components/landing/FooterSection";
import { HeaderSection } from "@/components/landing/HeaderSection";
import { formatEvents, getAgentData } from "@/lib/agent-data";
import { TRACKED_CHAINS_LABEL, TRACKED_PROTOCOLS } from "@/lib/coverage";

export const metadata: Metadata = {
  title: "Data | agent economy",
  description:
    "Public JSON feeds for AI agent payments, registrations, jobs, service listings, web standards, developer activity and markets.",
  alternates: { canonical: "https://agenteconomy.to/data" },
  twitter: {
    card: "summary_large_image",
    title: "Data | agent economy",
    description:
      "Public JSON feeds for AI agent payments, registrations, jobs, service listings, web standards, developer activity and markets.",
    creator: "@realdora_eth",
  },
};

// Top-level shape of agenteconomy.to/data.json. Descriptions are the data fields
// each key holds — what each protocol *is* lives on its own page (linked via href).
const SCHEMA: { key: string; what: string; href?: string }[] = [
  { key: "x402", href: "/x402", what: "Transactions, gross transfer volume, facilitators, market share, and monthly / daily / per-chain series." },
  { key: "olas", href: "/olas", what: "Total transactions, a per-chain breakdown, and a weekly series." },
  { key: "virtualsAcp", href: "/virtuals-acp", what: "Total memos, plus daily memos and unique senders." },
  { key: "erc8004Registry", href: "/erc-8004", what: "Agents registered — total, per chain, and daily." },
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

  const STATS = [
    { value: events, label: "indexed events" },
    { value: String(TRACKED_PROTOCOLS), label: "standards" },
    { value: TRACKED_CHAINS_LABEL, label: "chains" },
    { value: data.grossVolumeUsd === null ? "—" : `${(data.grossVolumeUsd / 1e6).toFixed(1)}M`, label: "x402 gross transfer volume" },
  ];

  return (
    <>
      <HeaderSection />
      <main id="overview" className="ae-route-page">
        {/* Hero */}
        <section className="ae-route-hero">
          <div>
            <div className="ae-route-kicker">/data</div>
            <h1>Data</h1>
            <p>
              Explore protocol activity, service listings, developer usage and markets through free JSON feeds.
            </p>
          </div>
          <Link href="/" className="ae-route-home-link">
            Back to home
            <ArrowRightIcon />
          </Link>
        </section>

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
            Choose a feed to open the JSON. No API key or signup required.
          </p>
          <div className="divide-y divide-[var(--line)]">
            {[
              ["data.json", "Protocol activity, including x402 payments, ERC-8004 registrations and Tempo channels."],
              ["web-sources.json", "Markets, directories, domain scans, SDK downloads and model usage. Also includes Masumi and Solana records."],
              ["coverage-extensions.json", "Virtuals ACP V2 jobs and ERC-8004 registration sources, with coverage notes."],
            ].map(([file, summary]) => (
              <div key={file} className="grid gap-2 py-5 md:grid-cols-[270px_1fr]">
                <a className="font-mono text-[15px] text-[#006f49] hover:underline w-fit" href={"/" + file}>{file} ↗</a>
                <p className="text-[var(--muted)] text-[15px] leading-relaxed max-w-2xl">{summary}</p>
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
