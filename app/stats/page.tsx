import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import Link from "next/link";

import "./stats.css";
import { StatsDirectory } from "@/components/stats/StatsDirectory";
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
      <main id="overview" className="ae-route-page stat-page">
        <header className="stat-intro">
          <h1>Agent economy <em>stats</em></h1>
          <p className="stat-answer">Explore payments, jobs, software use and adoption. For web scans and company reports, see <Link href="/agentic-commerce">agentic commerce data</Link>.</p>
        </header>
        <StatsDirectory entries={entries.map(({ doc, computed }) => {
          const first = computed?.rows[0];
          const metric = first && /^[>$≈\d]/.test(first.value) && !doc.definition ? { label: first.label, value: first.value } : null;
          return {
            slug: doc.slug, topic: doc.topic, question: doc.question, shortTitle: doc.shortTitle,
            seoDescription: doc.seoDescription, guide: !!doc.definition, metric,
            stamp: doc.definition ? null : asOfLabel(computed?.asOf),
          };
        })} />
        <p className="stat-index-note">Each topic has its own reporting dates. Explore the observations in <a href="/data.json">data.json</a> and{" "}
          <a href="/web-sources.json">web-sources.json</a>, or query the <Link href="/data">MCP endpoint</Link>.
        </p>
      </main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <FooterSection />
    </>
  );
}
