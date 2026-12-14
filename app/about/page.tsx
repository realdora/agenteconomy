import type { Metadata } from "next";
import Link from "next/link";

import { ArrowRightIcon } from "@/components/icons/ArrowRightIcon";
import { FooterSection } from "@/components/landing/FooterSection";
import { HeaderSection } from "@/components/landing/HeaderSection";
import { DASHBOARD_URL } from "@/lib/site-data";

export const metadata: Metadata = {
  title: "About | agent economy",
  description:
    "Independent data on AI agent payments, jobs, services and the adoption of agent commerce standards.",
  alternates: { canonical: "https://agenteconomy.to/about" },
  twitter: {
    card: "summary_large_image",
    title: "About | agent economy",
    description:
      "Independent data on AI agent payments, jobs, services and the adoption of agent commerce standards.",
    creator: "@realdora_eth",
  },
};

const PRINCIPLES = [
  {
    n: "01",
    title: "Neutral",
    body: "Independent of the protocols we track. No one pays for placement, a higher number, or a kinder chart.",
  },
  {
    n: "02",
    title: "Open by default",
    body: "The JSON feeds are free to read without an account or API key. Use them in your research, cite them or build on them.",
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
              Agent Economy tracks what AI agents do and the services, standards and tools people build for them.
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
          <p className="font-display italic text-[var(--ink)] text-[28px] leading-snug max-w-3xl mb-6">
            How much of agent commerce can we actually see?
          </p>
          <p className="text-[#3e443c] text-[16px] leading-relaxed max-w-3xl">
            Public blockchains show payments, registrations and completed jobs. Service directories show what agents
            can access. Weekly web scans show which commerce standards sites support. We put those observations
            side by side so you can compare the availability of tools with recorded activity.
          </p>
        </section>

        {/* What we stand for */}
        <section className="mt-24 border-t border-[var(--line)] pt-12">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] mb-10">What we stand for</div>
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
          <p className="font-display italic text-[var(--ink)] text-[26px] leading-snug max-w-3xl mb-6">
            An independent project — the code and the data are public.
          </p>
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
            Open, free, and one request away — come build on it.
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
    </>
  );
}
