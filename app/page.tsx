import { DASHBOARD_URL } from "@/lib/site-data";
import Script from "next/script";
import type { Metadata } from "next";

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
      <section className="citations wrap" aria-labelledby="cited-title">
        <h2 id="cited-title">Cited by</h2>
        <div className="citation-marks">
        <a className="cite-defiant" href="https://thedefiant.io/news/defi/cloudflare-wallets-ai-agents-stablecoin-x402" target="_blank" rel="noopener noreferrer"
          title="The Defiant · Cloudflare wallets and x402 payments" aria-label="The Defiant · Cloudflare wallets and x402 payments (opens in a new tab)">
          <img src="/edition/the-defiant.png" alt="The Defiant" width="576" height="163"/>
        </a>
        <a className="cite-fireblocks" href="https://www.fireblocks.com/blog/agent-economy-numbers-x402-data" target="_blank" rel="noopener noreferrer"
          title="Fireblocks · The Agent Economy by the Numbers" aria-label="Fireblocks · The Agent Economy by the Numbers (opens in a new tab)">
          <img src="/edition/fireblocks.svg" alt="Fireblocks" width="1139" height="192"/>
        </a>
        <a className="cite-insider" href="https://stablecoininsider.org/erc-8004/" target="_blank" rel="noopener noreferrer"
          title="Stablecoin Insider · ERC-8004 and on-chain agent identities" aria-label="Stablecoin Insider · ERC-8004 and on-chain agent identities (opens in a new tab)">
          <img src="/edition/stablecoin-insider.png" alt="Stablecoin Insider" width="500" height="500"/>
        </a>
        <a className="cite-eco" href="https://eco.com/support/en/articles/14845480-mcp-and-payments-a-2026-guide" target="_blank" rel="noopener noreferrer"
          title="Eco · MCP and Payments" aria-label="Eco · MCP and Payments (opens in a new tab)">
          <img src="/edition/eco.svg" alt="Eco" width="67" height="22"/>
        </a>
        </div>
      </section>
      <SourceWall />
      <section id="explore" className="explore wrap">
      <div className="heading">
      <h2>Inside the dashboard</h2>
      <a className="plain" href={DASHBOARD_URL}>Open Dashboard <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11"></path></svg></a></div>
      <DashboardCards />
      <DashboardTopics />
      <div className="research-links">
        <a href={GUIDE_PATH}>What is the agent economy? <span aria-hidden="true">↗</span></a>
        <a href="/agentic-commerce">Agentic commerce data <span aria-hidden="true">↗</span></a>
      </div>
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
