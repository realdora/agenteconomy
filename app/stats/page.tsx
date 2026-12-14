import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import Link from "next/link";

import { ArrowRightIcon } from "@/components/icons/ArrowRightIcon";
import { FooterSection } from "@/components/landing/FooterSection";
import { HeaderSection } from "@/components/landing/HeaderSection";
import { safeJsonLd } from "@/lib/seo";
import { getStatsContext, asOfLabel } from "@/lib/stats-data";
import { availableStatDocs } from "@/lib/stats-registry";

const SITE = "https://agenteconomy.to";

export const metadata: Metadata = pageMetadata(
  "/stats", "Agent Economy Statistics | AgentEconomy",
  "Explore AI agent statistics across commerce, service directories, model use, developer tools, payments and jobs. Check each observation against its source.",
);

export default async function StatsHub() {
  const ctx = await getStatsContext();
  const docs = availableStatDocs(ctx).sort((a,b) => Number(b.slug === "what-is-the-agent-economy") - Number(a.slug === "what-is-the-agent-economy"));
  const entries = docs.map((doc) => ({ doc, computed: doc.build(ctx) }));

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${SITE}/stats#collection`,
        url: `${SITE}/stats`,
        name: "Agent economy stats",
        description: metadata.description,
        isPartOf: { "@id": `${SITE}/#website` },
        mainEntity: { "@id": `${SITE}/stats#list` },
      },
      {
        "@type": "ItemList",
        "@id": `${SITE}/stats#list`,
        numberOfItems: docs.length,
        itemListElement: docs.map((doc, i) => ({
          "@type": "ListItem",
          position: i + 1,
          url: `${SITE}/stats/${doc.slug}`,
          name: doc.question,
          description: doc.seoDescription,
        })),
      },
    ],
  };

  return (
    <>
      <HeaderSection />
      <main id="overview" className="ae-route-page">
        <section className="ae-route-hero">
          <div>
            <div className="ae-route-kicker">/stats</div>
            <h1>Stats</h1>
            <p>Explore agent payments, jobs, software use and adoption. For web scans and company reports, see <Link className="underline underline-offset-4" href="/agentic-commerce">agentic commerce data</Link>.</p>
          </div>
          <Link href="/" className="ae-route-home-link">
            Back to home
            <ArrowRightIcon />
          </Link>
        </section>

        <section className="mt-20 space-y-0">
          {entries.map(({ doc, computed }) => {
            const stamp = !doc.definition && computed ? asOfLabel(computed.asOf) : null;
            const headline = !doc.definition && computed?.rows?.[0];
            return (
              <Link
                key={doc.slug}
                href={`/stats/${doc.slug}`}
                className="group grid gap-x-10 gap-y-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,0.6fr)] items-baseline border-t border-[var(--line)] py-8 last:border-b"
              >
                <div>
                  <h2 className="text-[var(--ink)] font-medium text-[20px] md:text-[22px] tracking-tight group-hover:text-[#006f49] transition">
                    {doc.question}
                  </h2>
                  <p className="text-[var(--muted)] text-[14px] leading-relaxed mt-2 max-w-xl">{doc.seoDescription}</p>
                </div>
                <div className="md:text-right">
                  {doc.definition && <span className="text-[var(--green)]">Read the guide →</span>}
                  {headline ? (
                    <div className="text-[var(--ink)] font-medium text-[24px] tabular-nums tracking-tight">{headline.value}</div>
                  ) : null}
                  {stamp ? (
                    <div className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[var(--muted)] mt-1.5">as of {stamp}</div>
                  ) : null}
                </div>
              </Link>
            );
          })}
        </section>

        <section className="mt-16 pb-4">
          <p className="text-[var(--muted)] text-[14px] leading-relaxed max-w-2xl">
            Each topic has its own sources and reporting dates. Explore the underlying observations in{" "}
            <a href="/data.json" className="underline decoration-[#90998c] underline-offset-4 hover:text-[var(--green)] transition">
              data.json
            </a>{" "}
            and{" "}
            <a href="/web-sources.json" className="underline decoration-[#90998c] underline-offset-4 hover:text-[var(--green)] transition">
              web-sources.json
            </a>
            , or query the{" "}
            <Link href="/data" className="underline decoration-[#90998c] underline-offset-4 hover:text-[var(--green)] transition">
              MCP endpoint
            </Link>
            .
          </p>
        </section>
      </main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <FooterSection />
    </>
  );
}
