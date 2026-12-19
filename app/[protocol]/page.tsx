import { DASHBOARD_URL } from "@/lib/site-data";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ArrowRightIcon } from "@/components/icons/ArrowRightIcon";
import { FooterSection } from "@/components/landing/FooterSection";
import { HeaderSection } from "@/components/landing/HeaderSection";
import { getProtocol, PROTOCOL_SLUGS } from "@/lib/protocol-data";
import { formatAsOf, getProtocolStats } from "@/lib/protocol-stats";
import { safeJsonLd } from "@/lib/seo";

type ProtocolPageProps = { params: Promise<{ protocol: string }> };

// Only the known protocols exist; anything else 404s.
export const dynamicParams = false;

export function generateStaticParams() {
  return PROTOCOL_SLUGS.map((protocol) => ({ protocol }));
}

export async function generateMetadata({ params }: ProtocolPageProps): Promise<Metadata> {
  const { protocol } = await params;
  const doc = getProtocol(protocol);
  if (!doc) return {};
  const canonical = `https://agenteconomy.to/${doc.slug}`;
  const titles: Record<string, string> = {
    x402: "How x402 works, payment volume and facilitators",
    "virtuals-acp": "Virtuals ACP jobs completed and legacy memo counts",
    "erc-8004": "ERC-8004 registrations by chain and daily activity",
    "tempo-mpp": "Tempo MPP roadmap, launch and payment channel data",
  };
  const stats = titles[doc.slug] ? null : await getProtocolStats(doc.slug);
  const title = (titles[doc.slug] ?? (stats?.headline
    ? `${doc.name} — ${stats.headline.value} ${stats.headline.noun}`
    : doc.name)) + " | AgentEconomy";

  return {
    title,
    description: doc.seoDescription,
    alternates: {
      canonical,
    },
    openGraph: {
      type: "article",
      url: canonical,
      siteName: "AgentEconomy",
      title,
      description: doc.seoDescription,
      images: [{ url: "/og.png?v=research1", width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: doc.seoDescription,
      images: ["/og.png?v=research1"],
      creator: "@realdora_eth",
    },
  };
}

export default async function ProtocolPage({ params }: ProtocolPageProps) {
  const { protocol } = await params;
  const doc = getProtocol(protocol);
  if (!doc) notFound();

  const stats = await getProtocolStats(doc.slug);
  const asOfLabel = stats ? formatAsOf(stats.asOf) : null;
  const siblings = PROTOCOL_SLUGS.filter((slug) => slug !== doc.slug)
    .map((slug) => getProtocol(slug))
    .filter((d): d is NonNullable<typeof d> => Boolean(d));

  const links: Record<string, [string,string][]> = {
    x402: [["/stats/x402-transactions","Monthly counts and volume"],["/stats/x402-daily-transactions","Daily transactions"],["/learn/agent-transactions","What counts as a transaction?"]],
    "virtuals-acp": [["/stats/virtuals-acp-activity","Compare jobs and memos"],["/stats/x402-vs-virtuals-acp","Virtuals ACP vs x402"]],
    "erc-8004": [["/stats/erc-8004-agents","Daily registrations"],["/stats/which-chain-has-the-most-ai-agents","Registrations by chain"]],
    "tempo-mpp": [["/stats/tempo-mpp-stats","Channel activity"],["/stats/x402-vs-tempo-mpp","Compare with x402"]],
  };
  const faq = [
    { q: `What is ${doc.name}?`, a: doc.overview },
    ...(stats?.faq ?? []),
    {
      q: "Where do these numbers come from?",
      a: doc.slug === "virtuals-acp" ? "The coverage-extensions.json feed tracks ACP V2 jobs. The data.json feed contains memos from the older Base contracts."
        : doc.slug === "masumi" ? "Weekly Cardano observations come from the Masumi section of web-sources.json."
        : "See data.json for protocol totals, timestamps and source records. Our methodology explains which events each total counts.",
    },
  ];

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `https://agenteconomy.to/${doc.slug}#faq`,
    mainEntity: faq.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };

  return (
    <>
      <HeaderSection />
      <main id="overview" className="ae-route-page">
        {/* Hero */}
        <section className="ae-route-hero">
          <div>
            <div className="ae-route-kicker">/{doc.slug}</div>
            <h1>{doc.name}</h1>
            <p>{links[doc.slug] && stats?.faq[0] ? stats.faq[0].a : doc.tagline}</p>
            {links[doc.slug] && <div className="flex flex-wrap gap-x-6 gap-y-3 mt-5 text-sm font-medium text-[var(--green)]">
              {links[doc.slug].map(([href, label]) => <Link key={href} href={href} className="hover:underline underline-offset-4">{label} →</Link>)}
            </div>}
          </div>
          <Link href={`${DASHBOARD_URL}/${doc.slug}`} className="ae-route-home-link">
            Open dashboard
            <ArrowRightIcon />
          </Link>
        </section>

        {doc.slug === "tempo-mpp" && (
          <section className="mt-10 border-t border-[var(--line)] pt-7" aria-labelledby="tempo-launch">
            <h2 className="text-2xl font-semibold tracking-tight" id="tempo-launch">Tempo MPP roadmap · what has shipped?</h2>
            <div className="mt-5 grid gap-6 md:grid-cols-3 text-[15px] leading-relaxed">
              <div><h3 className="font-semibold mb-2">Launched · March 18, 2026</h3>
                <a className="underline underline-offset-4" href="https://stripe.com/blog/machine-payments-protocol">Stripe and Tempo released MPP</a>. A session can pay for many API requests with a single initial authorization.</div>
              <div><h3 className="font-semibold mb-2">Trials reported at launch</h3>
                <a className="underline underline-offset-4" href="https://tempo.com/blog/mainnet/">Tempo described remittance tests</a> on its network. The announcement does not identify those transfers as MPP payments.</div>
              <div><h3 className="font-semibold mb-2">Still unknown · December 19, 2026</h3>
                These releases give no dated schedule for future MPP features. A payment channel can serve multiple requests, so the event count below cannot tell us how many orders were placed.</div>
            </div>
          </section>
        )}

        {/* Live numbers — server-rendered so the current figures are in the HTML */}
        <section className="mt-12 border-t border-[var(--line)] pt-8">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] mb-3">
            {doc.name} by the numbers
          </div>
          {stats ? (
            <>
              <p className="text-[var(--muted)] text-[15px] leading-relaxed max-w-3xl mb-8">
                {doc.slug === "virtuals-acp" ? "Legacy feed" : "Latest observations from AgentEconomy"}
                {asOfLabel ? (
                  <>
                    , updated as of <time dateTime={stats.asOf ?? undefined}>{asOfLabel}</time> (UTC)
                  </>
                ) : null}
                . Measured from public on-chain activity — see{" "}
                <Link href="/methodology" className="underline decoration-[#90998c] underline-offset-4 hover:text-[var(--green)] transition">
                  methodology
                </Link>
                .
              </p>
              <table className="w-full max-w-3xl border-collapse text-left">
                <caption className="sr-only">
                  {doc.name} observations by period and coverage
                </caption>
                <tbody>
                  {stats.rows.map((row) => (
                    <tr key={row.label} className="border-t border-[var(--line)]">
                      <th scope="row" className="py-3.5 pr-6 font-normal text-[var(--muted)] text-[15px] align-top">
                        {row.label}
                      </th>
                      <td className="py-3.5 text-[var(--ink)] font-medium text-[17px] tabular-nums">
                        {row.value}
                        {row.note ? <span className="ml-3 font-mono text-[11px] text-[var(--muted)] font-normal">{row.note}</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {stats.coverageNote ? (
                <p className="mt-6 max-w-3xl border-l border-[#afb5a8] pl-4 text-[var(--muted)] text-[13.5px] leading-relaxed">
                  {stats.coverageNote}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-[var(--muted)] text-[15px] leading-relaxed max-w-3xl">
              The figures are temporarily unavailable. Check the latest published data in{" "}
              <Link href="/data" className="underline decoration-[#90998c] underline-offset-4 hover:text-[var(--green)] transition">
                the dataset
              </Link>
              .
            </p>
          )}
          <div className="mt-9 flex flex-wrap items-center gap-x-8 gap-y-4">
            <Link href="/data" className="ae-hero-cta">
              Browse the data
              <ArrowRightIcon />
            </Link>
            <Link
              href="/methodology"
              className="font-mono text-[13px] uppercase tracking-[0.16em] text-[var(--muted)] hover:text-[var(--green)] transition"
            >
              How it&apos;s measured →
            </Link>
          </div>
        </section>

        {/* What it is */}
        <section className="mt-24 border-t border-[var(--line)] pt-12">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] mb-6">What it is</div>
          <p className="text-[#3e443c] text-[18px] leading-relaxed max-w-3xl">{doc.overview}</p>
        </section>

        {/* How it works */}
        <section className="mt-24 border-t border-[var(--line)] pt-12">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] mb-10">How it works</div>
          <div className="grid gap-x-10 gap-y-12 md:grid-cols-3">
            {doc.points.map((p, i) => (
              <div key={p.label}>
                <div className="font-mono text-[13px] text-[#006f49] mb-4">{String(i + 1).padStart(2, "0")}</div>
                <h3 className="text-[var(--ink)] font-medium text-[18px] tracking-tight mb-2.5">{p.label}</h3>
                <p className="text-[var(--muted)] text-[15px] leading-relaxed">{p.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Long-form protocol guide */}
        <section className="mt-28 border-t border-[var(--line)] pt-14">
          <div className="grid gap-12 lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)] lg:gap-16">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] mb-5">Protocol guide</div>
              <h2 className="font-display italic text-[var(--ink)] text-[32px] md:text-[44px] leading-[1.08] tracking-tight max-w-md">
                How to interpret {doc.name} activity
              </h2>
            </div>

            <div className="space-y-14">
              {doc.content.map((section, i) => (
                <article key={section.heading} className="border-t border-[var(--line)] pt-9 first:border-t-0 first:pt-0">
                  <div className="font-mono text-[12px] uppercase tracking-[0.2em] text-[#006f49] mb-4">
                    {String(i + 1).padStart(2, "0")} / {section.eyebrow}
                  </div>
                  <h3 className="font-display italic text-[var(--ink)] text-[28px] md:text-[34px] leading-[1.12] tracking-tight max-w-2xl mb-6">
                    {section.heading}
                  </h3>
                  <div className="space-y-5">
                    {section.body.map((paragraph) => (
                      <p key={paragraph} className="text-[#3e443c] text-[17px] leading-relaxed max-w-3xl">
                        {paragraph}
                      </p>
                    ))}
                  </div>

                  {section.callout ? (
                    <p className="mt-7 border-l border-[#006f49] pl-5 font-display italic text-[var(--ink)] text-[23px] leading-snug max-w-2xl">
                      {section.callout}
                    </p>
                  ) : null}

                  {section.bullets ? (
                    <div className="mt-9 grid gap-4 sm:grid-cols-3">
                      {section.bullets.map((item) => (
                        <div key={item.label} className="border-t border-[var(--line)] pt-4">
                          <h4 className="text-[var(--ink)] font-medium text-[15px] tracking-tight mb-2">{item.label}</h4>
                          <p className="text-[var(--muted)] text-[14px] leading-relaxed">{item.body}</p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ — visible Q&A, mirrored in FAQPage JSON-LD */}
        <section className="mt-28 border-t border-[var(--line)] pt-14">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] mb-10">
            Frequently asked questions
          </div>
          <div className="space-y-10 max-w-3xl">
            {faq.map((item) => (
              <div key={item.q}>
                <h3 className="text-[var(--ink)] font-medium text-[18px] tracking-tight mb-3">{item.q}</h3>
                <p className="text-[#3e443c] text-[15.5px] leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Related protocols — lateral links so authority flows between the guides */}
        <section className="mt-28 border-t border-[var(--line)] pt-14 pb-4">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] mb-10">
            Related protocols
          </div>
          <div className="grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {siblings.map((sib) => (
              <Link key={sib.slug} href={`/${sib.slug}`} className="group block border-t border-[var(--line)] pt-4">
                <div className="text-[var(--ink)] font-medium text-[16px] tracking-tight mb-2 group-hover:text-[#006f49] transition">
                  {sib.name}
                </div>
                <p className="text-[var(--muted)] text-[13.5px] leading-relaxed">{sib.tagline}</p>
              </Link>
            ))}
          </div>
        </section>
      </main>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd({
            ...doc.jsonLd,
            url: `https://agenteconomy.to/${doc.slug}`,
            name: doc.name,
            description: doc.seoDescription,
            // The page states "updated as of …" in prose; this is the same
            // instant in the form an engine can read without parsing copy.
            ...(stats?.asOf ? { dateModified: stats.asOf } : {}),
          }),
        }}
      />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(faqJsonLd) }} />
      <FooterSection />
    </>
  );
}
