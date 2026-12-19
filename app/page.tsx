import { DASHBOARD_URL } from "@/lib/site-data";
import Script from "next/script";
import type { Metadata } from "next";

import { CitedBy } from "@/components/landing/CitedBy";
import { SourceWall } from "@/components/landing/SourceWall";
import { DashboardCards } from "@/components/landing/DashboardCards";
import { LearnSection } from "@/components/landing/LearnSection";
import { DashboardTopics } from "@/components/landing/DashboardTopics";
import { FooterSection } from "@/components/landing/FooterSection";
import { HeaderSection } from "@/components/landing/HeaderSection";
import { getProtocolIndex } from "@/lib/protocol-index";
import { safeJsonLd, SITE_URL, SITE_TITLE, SITE_DESCRIPTION, GUIDE_PATH } from "@/lib/seo";
import "./styles/research.css";
import "./styles/reading.css";

// The order matches the three ribbon drawings in public/edition/home.js.
const ribbonTopics = [
  { name: "Jobs", path: "/virtuals-acp", logo: "/logos/protocols/virtuals.png", label: "Explore Virtuals ACP jobs" },
  { name: "Payments", path: "/x402", logo: "/logos/protocols/x402.png", label: "Explore x402 payments" },
  { name: "Adoption", path: "/standards-adoption", logo: "/logos/wall/cloudflare.svg", label: "Explore standards adoption" },
] as const;
const defaultTopic = ribbonTopics[1];

export const metadata: Metadata = {
  alternates: { canonical: SITE_URL },
};

export default async function Home() {
  const protocols = await getProtocolIndex();
  const protocolItemList = {
    "@type": "ItemList",
    "@id": `${SITE_URL}/#protocols`,
    name: "Agent Economy protocol index",
    numberOfItems: protocols.rows.length,
    itemListElement: protocols.rows.map((protocol, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: `${SITE_URL}${protocol.href}`,
      name: protocol.name,
      description: protocol.desc,
    })),
  };

  const homepageJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${SITE_URL}/#collection-page`,
        url: SITE_URL,
        name: SITE_TITLE,
        description: SITE_DESCRIPTION,
        isPartOf: { "@id": `${SITE_URL}/#website` },
        hasPart: [
          { "@type": "CollectionPage", name: "Citations", url: SITE_URL + "/citations" },
          { "@type": "WebPage", name: "What is the agent economy?", url: SITE_URL + GUIDE_PATH },
          { "@type": "CollectionPage", name: "Agentic commerce", url: SITE_URL + "/agentic-commerce" },
          { "@type": "CollectionPage", name: "Learn", url: SITE_URL + "/learn" },
          { "@type": "CollectionPage", name: "Agent economy stats", url: SITE_URL + "/stats" },
        ],
        mentions: { "@id": `${SITE_URL}/#protocols` },
      },
      protocolItemList,
    ],
  };

  return (
    <>
      <HeaderSection />
      <div className="edition look-A">
      <main id="overview">
      <section className="intro wrap" aria-label="Overview">
      <div className="intro-copy">
      <h1>The agent economy,<br/><em>in motion.</em></h1>
      <p>See how AI agents work, shop and pay. Compare reports from retailers and payment networks with blockchain data.</p>
      <div className="actions">
      <a className="primary" href={DASHBOARD_URL}>Open Dashboard <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11"></path></svg></a>
      <a className="plain" href="/methodology">How we measure</a></div>
      </div>
      <div className="art weave">
  <canvas id="weave" width="1320" height="880" aria-hidden="true"></canvas>

      <div className="switches" role="group" aria-label="Dashboard topics">
        {ribbonTopics.map(topic => (
          <button key={topic.path} type="button" aria-pressed={topic === defaultTopic}
            aria-controls="weave ribbon-link" data-href={DASHBOARD_URL + topic.path} data-label={topic.label}>
            <img className="glyph" src={topic.logo} alt="" />{topic.name}
          </button>
        ))}
      </div>

      <a id="ribbon-link" className="topic" href={DASHBOARD_URL + defaultTopic.path} aria-live="polite"><span>{defaultTopic.label}</span><svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11"/></svg></a></div></section>
      <CitedBy />
      <SourceWall />
      <section id="explore" className="explore wrap">
      <div className="heading">
      <h2>Inside the dashboard</h2>
      <a className="plain" href={DASHBOARD_URL}>Open Dashboard <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11"></path></svg></a></div>
      <DashboardCards />
      <DashboardTopics />
      </section>
      <LearnSection />
      <section className="build wrap">
      <h2>Use the data <em>in your own work.</em></h2>
      <p>Get the public data feeds, connect via MCP or read the monthly report.</p>
      <div className="actions">
      <a className="plain" href="/data">Read the API docs <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 10h15m-6-6 6 6-6 6"></path></svg></a>
      <a className="plain" href="/reports">Monthly reports <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 10h15m-6-6 6 6-6 6"></path></svg></a></div></section></main>
      </div>
      <Script src="/edition/home.js?v=open-ribbon-a" strategy="afterInteractive" />
      <FooterSection />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(homepageJsonLd) }} />
    </>
  );
}
