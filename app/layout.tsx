import { readFileSync } from "node:fs";
import { study } from "@/lib/ucp-study";
import { CreatorSupport } from "@/components/CreatorSupport";
import "./styles/creator.css";
import Script from "next/script";
import { CHATGPT_PLUGIN_URL, DASHBOARD_URL } from "@/lib/site-data";
import type { Metadata } from "next";
import { UsageAnalytics } from "@/components/UsageAnalytics";
import { safeJsonLd, SITE_URL, SITE_NAME, SITE_DESCRIPTION, SITE_TITLE, pageMetadata, GUIDE_PATH } from "@/lib/seo";
import "./globals.css";
import "./styles/edition.css";
import "./styles/routes.css";
import "./styles/reports.css";
import "./styles/subscribe.css";
import "./styles/updates.css";
import "./styles/assistant.css";

import "./styles/theme.css";

const themeScript = readFileSync(process.cwd() + "/public/edition/theme.js", "utf8");

// The native mobile menu accepts taps before React starts. Ship its updates
// handler with the panel, using only this static, first-party script.
const updatesScript = readFileSync(process.cwd() + "/public/edition/updates.js", "utf8");

function buildSiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: SITE_NAME,
        alternateName: ["Agent Economy", "agenteconomy.to"],
        url: SITE_URL,
        logo: `${SITE_URL}/icon.svg`,
        description: SITE_DESCRIPTION,
        sameAs: ["https://x.com/realdora_eth", "https://github.com/realdora/agenteconomy"],
        founder: {
          "@type": "Person",
          "@id": `${SITE_URL}/#founder`,
          name: "realdora",
          url: "https://x.com/realdora_eth",
          sameAs: ["https://x.com/realdora_eth", "https://github.com/realdora"],
        },
        knowsAbout: [
          "Agentic commerce", "AI adoption", "AI agent services", "AI model usage",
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
        name: SITE_NAME,
        alternateName: ["Agent Economy", "agenteconomy.to"],
        url: SITE_URL,
        description: SITE_DESCRIPTION,
        publisher: { "@id": `${SITE_URL}/#organization` },
        inLanguage: "en",
      },
      {
        "@type": "WebAPI",
        "@id": `${SITE_URL}/#api`,
        name: "AgentEconomy Data API",
        description: "Key-less JSON feeds and an MCP server (/api/mcp) for agents. See /openapi.json for the contract and /llms.txt for the agent index.",
        documentation: `${SITE_URL}/openapi.json`,
        termsOfService: `${SITE_URL}/data/terms`,
        provider: { "@id": `${SITE_URL}/#organization` },
      },
    ],
  };
}

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  ...pageMetadata("/", SITE_TITLE, SITE_DESCRIPTION),
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const siteJsonLd = buildSiteJsonLd();
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="theme-color" content="#faf8f4" suppressHydrationWarning />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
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
        <link
          rel="alternate"
          type="application/rss+xml"
          title="AgentEconomy — Research & Monthly Reports"
          href={`${SITE_URL}/feed.xml`}
        />
      </head>
      <body>
        {children}
        {/* Keep Support the creator first. Update the entries and release version on both hosts for every product release. */}
        <aside id="whats-new" data-version="edition-chatgpt-20270101" aria-labelledby="news-heading" hidden>
          <div className="news-date">January 2027</div>
          <h2 id="news-heading">What’s new</h2>
          <button type="button" aria-label="Close updates" data-dismiss><svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg></button>
          <div className="news-entries">
            <button className="support-pin" aria-controls="creator" data-creator type="button" aria-haspopup="dialog"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21 3.6 12.5C-2.8 5.2 6.4-1.6 12 5.9c5.6-7.5 14.8-.7 8.4 6.6Z"/></svg><strong>Support the creator</strong></button>
            <a href={CHATGPT_PLUGIN_URL} target="_blank" rel="noopener noreferrer"><strong>Use AgentEconomy in ChatGPT</strong><span>Ask about agent payments, jobs or adoption and get figures with dates and source links.</span></a>
            <a href="/citations"><strong>Who cites our data?</strong><span>Find our data in the 2027 outlooks from Coinbase Institutional and Sygnum Bank, alongside reporting and tools.</span></a>
            <a href="/research"><strong>Two revised studies on AI shopping</strong><span>See why an AI-assisted sale can look like a click, and how AI shapes what people buy before they reach checkout.</span></a>
            <a href="/data/usage-v1"><strong>Check the terms before you reuse data</strong><span>See which license or terms apply to each source. Cloudflare Radar data carries a non-commercial license.</span></a>
            <a href={DASHBOARD_URL + "/virtuals-acp"}><strong>Current figures and historical data</strong><span>Check the last Bazaar refresh, see which Virtuals totals are historical and review past ERC-8004 differences.</span></a>
            <a href={study.path}><strong>{study.title}</strong><span>{study.finding}</span></a>
            <a href="/stats"><strong>Explore the new Stats directory</strong></a>
            <a href="/data#mcp"><strong>AI assistant setup guides</strong></a>
            <a href="/reports/2026-11"><strong>Share November’s findings</strong><span>The new share card pairs payment and registration trends with Visa’s issuer figures.</span></a>
            <a href={DASHBOARD_URL + "/agent-supply"}><strong>Source dates</strong><span>Check when MCP and Virtuals figures were last verified. Smithery is now shown as a historical snapshot.</span></a>
            <a href={DASHBOARD_URL + "/x402#activity"}><strong>Share a chart with its source</strong><span>Open a chart snapshot and choose Copy source link to send readers straight to the chart.</span></a>
            <a href="/learn"><strong>Learn</strong></a>
            <a href="/research/who-checked-out"><strong>How AI shapes what we buy</strong><span>Why shoppers switch brands even when they place the order themselves.</span></a>
            <a href={DASHBOARD_URL + "/x402#activity"}><strong>Embed &amp; cite charts</strong><span>Share a chart that updates with the dashboard or keep a fixed copy.</span></a>
            <a href={GUIDE_PATH}><strong>What is the agent economy?</strong><span>Follow an agent from finding a service to paying for it, with links to the data behind each step.</span></a>
            <a href={DASHBOARD_URL + "/#submit-source"}><strong>Submit a source</strong><span>Suggest a dataset, report or protocol directly from the dashboard.</span></a>
            <a href="/agentic-commerce"><strong>Agentic commerce</strong><span>Follow weekly web signals and read dated disclosures from Visa, Shopify and other companies.</span></a>
            <a href={DASHBOARD_URL + "/standards-adoption"}><strong>Agentic commerce on the web</strong><span>See how many sites Cloudflare Radar detects with UCP, x402 and other standards each week.</span></a>
            <a href={DASHBOARD_URL + "/x402"}><strong>Celo joins the x402 daily breakdown</strong><span>Daily activity includes the Celo facilitator signer from December 12.</span></a>
            <a href="https://www.fireblocks.com/blog/agent-economy-numbers-x402-data" target="_blank" rel="noopener noreferrer"><strong>In the press</strong><span>See how Fireblocks used our x402 data in its research on agent payments.</span></a>
          </div>
          <label className="news-preference">
            <input type="checkbox" data-until-update defaultChecked />
            Don’t show again until the next update
          </label>
        </aside>
        <CreatorSupport />
        <Script src="/edition/creator.js" strategy="afterInteractive" integrity="sha384-TzXR60Nx+0CEFzObnuw7Xvzb7ZTxT4PyGC0rCip1EtYKEUkXZeAkOEhEP3vi+7uU" />
        <script dangerouslySetInnerHTML={{ __html: updatesScript }} />
        <UsageAnalytics />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(siteJsonLd) }} />
      </body>
    </html>
  );
}
