import { pageJsonLd, pageMetadata, SITE_URL } from "@/lib/seo";
import type { Metadata } from "next";
import Link from "next/link";

import { ArrowRightIcon } from "@/components/icons/ArrowRightIcon";
import { FooterSection } from "@/components/landing/FooterSection";
import { HeaderSection } from "@/components/landing/HeaderSection";
import { DASHBOARD_URL } from "@/lib/site-data";

export const metadata: Metadata = pageMetadata(
  "/methodology", "How We Measure the Agent Economy | AgentEconomy",
  "See how we check company disclosures, web adoption, AI model use and blockchain data. Learn what each source covers and how often it changes.",
);

const MEASURES = [
  {
    step: "Review company disclosures",
    body: "We check announcements from merchants and payment providers against the original publication. We record when it appeared and which period it covers. Companies publish irregularly. A gap means we have no new disclosure for that period.",
  },
  {
    step: "Measure protocol activity",
    body: "We read public records through Dune, network nodes and indexers. Each protocol has its own unit, such as a payment, a registration or a channel event. The activity index counts events across those series.",
  },
  {
    step: "Check what agents can use",
    body: "We track provider domains in x402 Bazaar and server names in the MCP Registry. Directories can overlap, so we show their counts separately. A listing tells us a service is available for discovery.",
  },
  {
    step: "Look for signs of adoption",
    body: "Cloudflare Radar scans domains weekly for standards such as UCP and x402. These counts describe the sites scanned that week. They cannot tell us how many purchases took place.",
  },
  {
    step: "Put activity in context",
    body: "OpenRouter reports model usage, npm and PyPI report package downloads, and CoinGecko provides prices and trading volume. Automated installs can contribute downloads. We keep all of these figures separate from the on-chain activity index.",
  },
];

// Keep these in step with lib/metric-scope.ts, which describes the same series to the API.
const COUNTS = [
  {
    name: "x402", href: "/x402", unit: "Transactions",
    counts: "One EVM transaction or one Solana transfer through a facilitator address we track.",
    limit: "Repeat calls and possible tests are included. The total can’t show how many buyers there are.",
  },
  {
    name: "ERC-8004", href: "/erc-8004", unit: "Registrations",
    counts: "One registration event on a mainnet we track. Testnets are excluded.",
    limit: "One operator can register many agents, so this isn’t a count of active agents.",
  },
  {
    name: "Virtuals ACP", href: "/virtuals-acp", unit: "Jobs and memos",
    counts: "Jobs on the current ACP V2 contracts, on EVM chains only. Memos on the older Base contracts are a separate series.",
    limit: "One job can produce several memos. Never add the two series together.",
  },
  {
    name: "Olas", href: "/olas", unit: "Transactions",
    counts: "One transaction from the Olas activity we track, reported by week.",
    limit: "One address can submit many transactions. A transaction isn’t a finished task.",
  },
  {
    name: "Tempo MPP", href: "/tempo-mpp", unit: "Channel events",
    counts: "One payment-channel event on Tempo. Off-chain vouchers are excluded.",
    limit: "One channel can support many requests, so events don’t equal purchases.",
  },
  {
    name: "Masumi", href: "/masumi", unit: "Escrow transactions",
    counts: "One transaction on the Masumi mainnet payment contract on Cardano.",
    limit: "One job can involve several escrow transactions.",
  },
];

const definitions = {
  "@type": "DefinedTermSet", "@id": SITE_URL + "/methodology#counts",
  name: "What each protocol figure counts",
  hasDefinedTerm: COUNTS.map((c) => ({
    "@type": "DefinedTerm", name: `${c.name} ${c.unit.toLowerCase()}`,
    description: `${c.counts} ${c.limit}`, url: SITE_URL + c.href,
  })),
};

export default function MethodologyPage() {
  return (
    <>
      <HeaderSection />
      <main id="overview" className="ae-route-page">
        {/* Hero */}
        <section className="ae-route-hero">
          <div>
            <div className="ae-route-kicker">/methodology</div>
            <h1>Methodology</h1>
            <p>We compare public records, web scans and company reports. Each source answers a different question about how people use AI agents.</p>
          </div>
          <Link href="/" className="ae-route-home-link">
            Back to home
            <ArrowRightIcon />
          </Link>
        </section>

        {/* Source definitions */}
        <section className="mt-24 border-t border-[var(--line)] pt-12">
          <h2 className="font-display text-[28px] leading-snug max-w-3xl mb-8">
            What each source can tell us
          </h2>
          <ol className="flex flex-col">
            {MEASURES.map((s, i) => (
              <li
                key={s.step}
                className="grid grid-cols-[auto_1fr] gap-x-6 md:gap-x-10 py-7 border-t border-[var(--line)] first:border-t-0"
              >
                <span className="font-mono text-[13px] text-[var(--muted)] tabular-nums pt-1">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3 className="text-[var(--ink)] font-medium text-[19px] tracking-tight mb-2">{s.step}</h3>
                  <p className="text-[var(--muted)] text-[15px] leading-relaxed max-w-2xl">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Unit definitions */}
        <section id="counts" className="mt-24 scroll-mt-24 border-t border-[var(--line)] pt-12">
          <h2 className="font-display text-[28px] leading-snug max-w-3xl mb-8">
            What each protocol figure counts
          </h2>
          <dl>
            {COUNTS.map((c) => (
              <div key={c.name} className="grid gap-x-8 gap-y-2 py-6 border-t border-[var(--line)] first:border-t-0 md:grid-cols-[220px_1fr_1fr]">
                <dt>
                  <Link href={c.href} className="font-medium text-[19px] tracking-tight">{c.name}</Link>
                  <span className="block text-[14px] text-[var(--muted)]">{c.unit}</span>
                </dt>
                <dd className="text-[15px] leading-relaxed">{c.counts}</dd>
                <dd className="text-[15px] leading-relaxed text-[var(--muted)]">{c.limit}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-24 border-t border-[var(--line)] pt-12">
          <h2 className="font-display text-[28px] leading-snug max-w-3xl mb-6">
            Before you compare two figures
          </h2>
          <ul className="list-disc pl-5 space-y-3 text-[16px] leading-relaxed max-w-3xl marker:text-[var(--green)]">
            <li>Check the observation date. Each source updates on its own schedule, so two figures on one page can describe different days.</li>
            <li>Daily figures end at midnight UTC and leave out the day still in progress. Domain scans are weekly. <Link className="underline underline-offset-4" href="/agentic-commerce">Company figures</Link> keep their original reporting periods.</li>
            <li>Don’t add series together. The same payment can appear in more than one.</li>
            <li>A missing observation isn’t a zero. When a source fails, we show its last confirmed value and date.</li>
            <li>Corrections can change past values. <Link className="underline underline-offset-4" href="/reports">Monthly reports</Link> are fixed editions, and a correction is published as a new revision.</li>
          </ul>
        </section>

        <section id="cite" className="mt-24 scroll-mt-24 border-t border-[var(--line)] pt-12">
          <h2 className="font-display text-[28px] leading-snug max-w-3xl mb-6">
            How to cite a figure
          </h2>
          <p className="text-[16px] leading-relaxed max-w-3xl">
            Name AgentEconomy, link to the page you used and give the observation date shown beside the figure. To cite a figure that won’t change, use a monthly report and its edition number. You can also <Link className="underline underline-offset-4" href="/citations">see who has cited our data</Link> and <Link className="underline underline-offset-4" href="/about">read about the project</Link>.
          </p>
          <Link
            href="/data"
            className="mt-6 inline-block font-mono text-[13px] uppercase tracking-[0.16em] text-[var(--muted)] hover:text-[var(--green)] transition"
          >
            See what&apos;s in the dataset →
          </Link>
        </section>

        {/* CTA */}
        <section className="mt-24 border-t border-[var(--line)] pt-12 flex flex-col items-start gap-6">
          <p className="font-display italic text-[var(--ink)] text-[28px] leading-snug max-w-2xl">
            Check the source, date and limitations for each metric.
            {" "}<Link className="underline underline-offset-4" href="/learn/agent-transactions">See which actions count as transactions.</Link>
          </p>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
            <a href={DASHBOARD_URL} className="ae-hero-cta">
              Open dashboard
              <ArrowRightIcon />
            </a>
            <a
              href={DASHBOARD_URL + "/methodology"}
              className="font-mono text-[13px] uppercase tracking-[0.16em] text-[var(--muted)] hover:text-[var(--green)] transition"
            >
              View source details →
            </a>
          </div>
        </section>
      </main>
      <FooterSection />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: pageJsonLd("WebPage", "/methodology", metadata, {
        mainEntity: { "@id": SITE_URL + "/methodology#counts" }, dateModified: "2026-12-22",
      }, [definitions]) }} />
    </>
  );
}
