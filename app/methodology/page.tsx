import type { Metadata } from "next";
import Link from "next/link";

import { ArrowRightIcon } from "@/components/icons/ArrowRightIcon";
import { FooterSection } from "@/components/landing/FooterSection";
import { HeaderSection } from "@/components/landing/HeaderSection";
import { DASHBOARD_URL } from "@/lib/site-data";

export const metadata: Metadata = {
  title: "Methodology | agent economy",
  description:
    "How Agent Economy measures protocol activity and reports service listings, web standards, developer activity and market data.",
  alternates: { canonical: "https://agenteconomy.to/methodology" },
  twitter: {
    card: "summary_large_image",
    title: "Methodology | agent economy",
    description:
      "How Agent Economy measures protocol activity and reports service listings, web standards, developer activity and market data.",
    creator: "@realdora_eth",
  },
};

const MEASURES = [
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
            <p>We measure activity on public blockchains and track adoption through directories, web scans and usage reports.</p>
          </div>
          <Link href="/" className="ae-route-home-link">
            Back to home
            <ArrowRightIcon />
          </Link>
        </section>

        {/* Source definitions */}
        <section className="mt-24 border-t border-[var(--line)] pt-12">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] mb-3">How we measure</div>
          <p className="font-display italic text-[var(--ink)] text-[26px] leading-snug max-w-3xl mb-12">
            What each source can tell us.
          </p>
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

        {/* Coverage — the full per-protocol breakdown lives on /data */}
        <section className="mt-24 border-t border-[var(--line)] pt-12">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] mb-3">Coverage</div>
          <p className="font-display italic text-[var(--ink)] text-[26px] leading-snug max-w-3xl mb-6">
            Each source has its own reporting period. Check the date on the dashboard before comparing figures.
          </p>
          <Link
            href="/data"
            className="font-mono text-[13px] uppercase tracking-[0.16em] text-[var(--muted)] hover:text-[var(--green)] transition"
          >
            See what&apos;s in the dataset →
          </Link>
        </section>

        {/* CTA */}
        <section className="mt-24 border-t border-[var(--line)] pt-12 flex flex-col items-start gap-6">
          <p className="font-display italic text-[var(--ink)] text-[28px] leading-snug max-w-2xl">
            Check the source, date and limitations for each metric.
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
    </>
  );
}
