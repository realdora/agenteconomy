import { pageJsonLd, pageMetadata, SITE_URL } from "@/lib/seo";
import type { Metadata } from "next";
import Link from "next/link";

import { ArrowRightIcon } from "@/components/icons/ArrowRightIcon";
import { FooterSection } from "@/components/landing/FooterSection";
import { HeaderSection } from "@/components/landing/HeaderSection";
import { DASHBOARD_URL } from "@/lib/site-data";

export const metadata: Metadata = pageMetadata(
  "/about", "About AgentEconomy | AgentEconomy",
  "Independent research on AI agent commerce, services, work and payments. Learn how AgentEconomy reports evidence from businesses, web scans and public protocols.",
);

const PRINCIPLES = [
  {
    n: "01",
    title: "Neutral",
    body: "Independent of the protocols we track. No one pays for placement, a higher number, or a kinder chart.",
  },
  {
    n: "02",
    title: "Open by default",
    body: "The JSON feeds are free to read without an account or API key. Cite the original sources and check their terms before reusing the data.",
  },
  {
    n: "03",
    title: "Clear definitions",
    body: "We label each metric by source and unit. A service listing, a software download and a payment each tell you something different.",
  },
];

export default function AboutPage() {
  return (
    <>
      <HeaderSection />
      <main id="overview" className="ae-route-page">
        {/* Hero */}
        <section className="ae-route-hero">
          <div>
            <div className="ae-route-kicker">/about</div>
            <h1>About</h1>
            <p>
              AgentEconomy is an independent data and research project tracking how AI agents find services, perform work and make payments.
            </p>
          </div>
          <Link href="/" className="ae-route-home-link">
            Back to home
            <ArrowRightIcon />
          </Link>
        </section>

        {/* Why */}
        <section className="mt-24 border-t border-[var(--line)] pt-12">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] mb-3">Why</div>
          <h2 className="font-display text-[28px] leading-snug max-w-3xl mb-6">
            How can we tell when people use agents?
          </h2>
          <p className="text-[#3e443c] text-[16px] leading-relaxed max-w-3xl">
            A retailer can count orders that started in an AI service. A payment network might report a pilot or the number of participating banks. We publish those <Link href="/agentic-commerce" className="underline underline-offset-4">company disclosures</Link> alongside weekly web scans, service directories, model usage and public blockchain records. Each measure captures a different part of <Link href="/stats/what-is-the-agent-economy" className="underline underline-offset-4">the agent economy</Link>.
          </p>
          <p className="mt-4 text-[16px]">
            <Link href="/research/ucp-adoption" className="underline underline-offset-4">Explore an original study</Link> or{" "}
            <Link href="/citations" className="underline underline-offset-4">see where our research has been cited</Link>.
          </p>
        </section>

        {/* What we stand for */}
        <section className="mt-24 border-t border-[var(--line)] pt-12">
          <h2 className="font-display text-[28px] leading-snug mb-10">What we stand for</h2>
          <div className="grid gap-x-10 gap-y-12 md:grid-cols-3">
            {PRINCIPLES.map((p) => (
              <div key={p.n}>
                <div className="font-mono text-[13px] text-[#006f49] mb-4">{p.n}</div>
                <h3 className="text-[var(--ink)] font-medium text-[20px] tracking-tight mb-2.5">{p.title}</h3>
                <p className="text-[var(--muted)] text-[15px] leading-relaxed">{p.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Built in the open */}
        <section className="mt-24 border-t border-[var(--line)] pt-12">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] mb-3">Built in the open</div>
          <h2 className="font-display text-[28px] leading-snug max-w-3xl mb-6">
            An independent project — the code and the data are public.
          </h2>
          <p className="text-[#3e443c] text-[16px] leading-relaxed max-w-3xl mb-8">
            @realdora_eth builds and maintains Agent Economy. Read how each source contributes to the dashboard or
            explore the public feeds yourself.
          </p>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
            <Link href="/methodology" className="ae-hero-cta">
              Read the methodology
              <ArrowRightIcon />
            </Link>
            <Link
              href="/data"
              className="font-mono text-[13px] uppercase tracking-[0.16em] text-[var(--muted)] hover:text-[var(--green)] transition"
            >
              Browse the data →
            </Link>
          </div>
        </section>

        {/* Connect */}
        <section className="mt-24 border-t border-[var(--line)] pt-12 flex flex-col items-start gap-6">
          <p className="font-display italic text-[var(--ink)] text-[26px] leading-snug max-w-2xl">
            Explore the data and <a href="/data/usage-v1" className="underline">check source licenses</a>.
          </p>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
            <a href={DASHBOARD_URL} className="ae-hero-cta">
              Open dashboard
              <ArrowRightIcon />
            </a>
            <a
              href="https://github.com/realdora/agenteconomy"
              className="font-mono text-[13px] uppercase tracking-[0.16em] text-[var(--muted)] hover:text-[var(--green)] transition"
            >
              GitHub →
            </a>
            <a
              href="https://x.com/realdora_eth"
              className="font-mono text-[13px] uppercase tracking-[0.16em] text-[var(--muted)] hover:text-[var(--green)] transition"
            >
              X →
            </a>
          </div>
        </section>
      </main>
      <FooterSection />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: pageJsonLd("AboutPage", "/about", metadata, {
        mainEntity: { "@id": SITE_URL + "/#organization" },
      }) }} />
    </>
  );
}
