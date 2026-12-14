import { CreatorSupport } from "@/components/CreatorSupport";
import "./styles/creator.css";
import Script from "next/script";
import { DASHBOARD_URL } from "@/lib/site-data";
import type { Metadata } from "next";
import { UsageAnalytics } from "@/components/UsageAnalytics";
import { formatEvents, getAgentData } from "@/lib/agent-data";
import { safeJsonLd } from "@/lib/seo";
import "./globals.css";
import "./styles/edition.css";
import "./styles/routes.css";
import "./styles/reports.css";
import "./styles/updates.css";

export const viewport = { colorScheme: "light", themeColor: "#faf8f4" };

const TITLE = "agent economy — AI agent payments, commerce and adoption";
// Social-card title mirrors the OG image headline; the two-axis framing keeps the
// on-chain "measured" claim honest now that off-chain (sourced) signal is shown too.
const OG_TITLE = "The data authority for the agent economy";
const SITE_URL = "https://agenteconomy.to";

// The first on-chain month the pipeline covers; used as the Dataset's temporal
// lower bound so the coverage window is machine-readable rather than implied.
const COVERAGE_START = "2025-10-01";

// Built per-request so the Dataset can carry the feed's real dateModified —
// the freshness signal engines read machine-readably, rather than inferring it
// from the "as of" prose on the page.
function buildSiteJsonLd(updatedAt: string | null, totals: { events: number | null; volumeUsd: number | null; chains: number }) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: "agent economy",
        url: SITE_URL,
        logo: `${SITE_URL}/og.png`,
        description: "Independent data on AI agent payments, jobs, services and developer activity.",
        sameAs: ["https://x.com/realdora_eth", "https://github.com/realdora/agenteconomy"],
        founder: {
          "@type": "Person",
          "@id": `${SITE_URL}/#founder`,
          name: "realdora",
          url: "https://x.com/realdora_eth",
          sameAs: ["https://x.com/realdora_eth", "https://github.com/realdora"],
        },
        knowsAbout: [
          "AI agent payments",
          "x402",
          "ERC-8004",
          "Virtuals ACP",
          "Olas",
          "Tempo MPP",
          "stablecoin settlement",
          "on-chain analytics",
        ],
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        name: "agent economy",
        url: SITE_URL,
        description: "Data on AI agent payments, jobs, services and the adoption of agentic commerce standards.",
        publisher: { "@id": `${SITE_URL}/#organization` },
        inLanguage: "en",
      },
      {
        "@type": "Dataset",
        "@id": `${SITE_URL}/#dataset`,
        name: "Agent economy data",
        description:
          "On-chain payments, jobs, registrations and channel events, plus service listings, web standards, model usage, developer downloads and market data.",
        url: `${SITE_URL}/data`,
        license: `${SITE_URL}/about`,
        isAccessibleForFree: true,
        creator: { "@id": `${SITE_URL}/#organization` },
        publisher: { "@id": `${SITE_URL}/#organization` },
        ...(updatedAt ? { dateModified: updatedAt } : {}),
        temporalCoverage: `${COVERAGE_START}/..`,
        measurementTechnique:
          "Public blockchain events grouped by protocol and date, with separate snapshots from registries, domain scans, usage reports and market APIs.",
        keywords: [
          "agent economy",
          "AI agent payments",
          "x402",
          "ERC-8004",
          "Virtuals ACP",
          "Olas",
          "Tempo MPP",
          "stablecoin settlement",
          "on-chain data",
        ],
        variableMeasured: [
          ...(totals.events === null ? [] : [{ "@type": "PropertyValue", name: "Total tracked agent-economy events", value: totals.events, unitText: "events" }]),
          ...(totals.volumeUsd === null ? [] : [{ "@type": "PropertyValue", name: "x402 gross transfer volume", value: totals.volumeUsd, unitText: "USD" }]),
          { "@type": "PropertyValue", name: "Chains covered", value: totals.chains, unitText: "chains" },
        ],
        distribution: [
          { "@type": "DataDownload", name: "On-chain feed", encodingFormat: "application/json", contentUrl: `${SITE_URL}/data.json` },
          { "@type": "DataDownload", name: "Web and supplementary network sources", encodingFormat: "application/json", contentUrl: `${SITE_URL}/web-sources.json` },
          { "@type": "DataDownload", name: "Registration sources and job coverage", encodingFormat: "application/json", contentUrl: `${SITE_URL}/coverage-extensions.json` },
        ],
      },
      {
        "@type": "WebAPI",
        "@id": `${SITE_URL}/#api`,
        name: "agent economy data API",
        description: "Key-less JSON feeds and an MCP server (/api/mcp) for agents. See /openapi.json for the contract and /llms.txt for the agent index.",
        documentation: `${SITE_URL}/openapi.json`,
        termsOfService: `${SITE_URL}/about`,
        provider: { "@id": `${SITE_URL}/#organization` },
      },
    ],
  };
}

// Description tracks the live event total so the SEO/social copy stays in sync with the page.
export async function generateMetadata(): Promise<Metadata> {
  const { totalEvents } = await getAgentData();
  const ev = totalEvents === null ? "on-chain activity" : `about ${formatEvents(totalEvents)} on-chain events`;
  const social = `Explore ${ev} across AI agent protocols, plus service listings, commerce standards, developer activity and token markets.`;
  return {
    metadataBase: new URL("https://agenteconomy.to"),
    title: TITLE,
    description: social,
    applicationName: "agent economy",
    openGraph: {
      type: "website",
      url: "https://agenteconomy.to",
      siteName: "agent economy",
      title: OG_TITLE,
      description: social,
      images: [{ url: "/og.png?v=paper1", width: 1200, height: 630, alt: OG_TITLE }],
    },
    twitter: {
      card: "summary_large_image",
      site: "@realdora_eth",
      creator: "@realdora_eth",
      title: OG_TITLE,
      description: social,
      images: ["/og.png?v=paper1"],
    },
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { updatedAt, totalEvents, price, grossVolumeUsd } = await getAgentData();
  const siteJsonLd = buildSiteJsonLd(updatedAt, {
    events: totalEvents,
    volumeUsd: grossVolumeUsd,
    chains: price.chains,
  });

  return (
    <html lang="en">
      <head>
        {/* Self-hosted fonts are declared in CSS, so without preload the browser only
            discovers them after the stylesheet parses — this puts them first in line. */}
        <link
          rel="preload"
          href="/fonts/Geist_Variable-s.p.0-te~ja_gpvcf.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/Denton_Regular-s.p.07x_slr5ebkwx.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        {children}
        {/* Keep Support the creator first. Update the entries and release version on both hosts for every product release. */}
        <aside id="whats-new" data-version="edition-commerce-charts-1214" aria-labelledby="news-heading" hidden>
          <div className="news-date">December 2026</div>
          <h2 id="news-heading">What’s new</h2>
          <button type="button" aria-label="Close updates" data-dismiss><svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg></button>
          <button className="support-pin" aria-controls="creator" data-creator type="button" aria-haspopup="dialog"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21 3.6 12.5C-2.8 5.2 6.4-1.6 12 5.9c5.6-7.5 14.8-.7 8.4 6.6Z"/></svg><strong>Support the creator</strong></button>
          <a href={DASHBOARD_URL + "/#submit-source"}><strong>Submit a source</strong><span>Suggest a dataset, report or protocol directly from the dashboard.</span></a>
          <a href={DASHBOARD_URL + "/agentic-commerce"}><strong>Agentic commerce</strong><span>Follow weekly web signals and read dated disclosures from Visa, Shopify and other companies.</span></a>
          <a href={DASHBOARD_URL + "/x402#activity"}><strong>Share a single chart</strong><span>Choose your dates, switch to weekly totals and save a snapshot in light or dark mode.</span></a>
          <a href={DASHBOARD_URL + "/standards-adoption"}><strong>Agentic commerce on the web</strong><span>See how many sites Cloudflare Radar detects with UCP, x402 and other standards each week.</span></a>
          <a href="/reports"><strong>Share a monthly report</strong><span>Copy the highlights or download a card with the month’s figures.</span></a>
          <a href={DASHBOARD_URL + "/x402"}><strong>Celo joins the x402 daily breakdown</strong><span>Daily activity includes the Celo facilitator signer from December 12.</span></a>
          <a href="https://www.fireblocks.com/blog/agent-economy-numbers-x402-data" target="_blank" rel="noopener noreferrer"><strong>In the press</strong><span>See how Fireblocks used our x402 data in its research on agent payments.</span></a>
        </aside>
        <CreatorSupport />
        <Script src="/edition/creator.js" strategy="afterInteractive" integrity="sha384-TzXR60Nx+0CEFzObnuw7Xvzb7ZTxT4PyGC0rCip1EtYKEUkXZeAkOEhEP3vi+7uU" />
        <Script src="/edition/updates.js" strategy="afterInteractive" />
        <UsageAnalytics />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(siteJsonLd) }} />
      </body>
    </html>
  );
}
