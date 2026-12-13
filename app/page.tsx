import { DASHBOARD_URL } from "@/lib/site-data";
import Script from "next/script";
import type { Metadata } from "next";

import { FooterSection } from "@/components/landing/FooterSection";
import { HeaderSection } from "@/components/landing/HeaderSection";
import { getProtocolIndex } from "@/lib/protocol-index";
import { safeJsonLd } from "@/lib/seo";

const SITE_URL = "https://agenteconomy.to";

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
        name: "agent economy",
        description: "The data authority for the agent economy, covering tracked agent-payment and agent-infrastructure protocols.",
        isPartOf: { "@id": `${SITE_URL}/#website` },
        mainEntity: { "@id": `${SITE_URL}/#protocols` },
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
      <p>See how AI agents make payments, register identities and complete jobs across public blockchains.</p>
      <div className="actions">
      <a className="primary" href={DASHBOARD_URL}>Open Dashboard <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11"></path></svg></a>
      <a className="plain" href="/methodology">How we measure</a></div>
      </div>
      <div className="art weave">
  <canvas id="weave" width="1320" height="880" aria-hidden="true"></canvas>

      <div className="switches" role="group" aria-label="Activity type">
      <button type="button" aria-pressed="false" aria-controls="weave"><img className="glyph glyph-4" src="/logos/protocols/olas.png" alt=""/>Transactions</button>
      <button type="button" aria-pressed="true" aria-controls="weave"><img className="glyph glyph-0" src="/logos/protocols/x402.png" alt=""/>Payments</button>
      <button type="button" aria-pressed="false" aria-controls="weave"><img className="glyph glyph-3" src="/logos/protocols/tempo.svg" alt=""/>Channels</button></div>

      <a className="topic" href={DASHBOARD_URL + "/x402"} aria-live="polite"><span>Explore x402 payments</span><svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11"/></svg></a></div></section>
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
      <section id="sources" className="source-wall wrap" aria-labelledby="wall-title">
      <h2 id="wall-title">The standards, partners and sources <em>behind the data.</em></h2>
      <dl>
      <div className="source-row">
      <dt>Standards by</dt>
      <dd><span className="source-mark"><img src="/logos/wall/coinbase.svg" alt="" style={{height:26}}/>Coinbase</span><span className="source-mark"><img src="/logos/wall/ethereum.svg" alt="" className="mono" style={{height:28}}/>Ethereum</span><span className="source-mark"><img src="/logos/wall/stripe.svg" alt="" style={{height:26}}/>Stripe</span><span className="source-mark"><img src="/logos/wall/tempo.svg" alt="" className="mono" style={{height:26}}/>Tempo</span><span className="source-mark"><img src="/logos/protocols/virtuals.png" alt="" style={{height:27}}/>Virtuals</span><span className="source-mark"><img src="/logos/protocols/olas.png" alt="" className="mono" style={{height:26}}/>Olas</span></dd></div>
      <div className="source-row">
      <dt>x402 partners</dt>
      <dd><span className="source-mark"><img src="/logos/wall/google.svg" alt="" style={{height:26}}/>Google</span><span className="source-mark"><img src="/logos/wall/visa.svg" alt="" className="mono" style={{height:20}}/>Visa</span><span className="source-mark"><img src="/logos/wall/aws.svg" alt="" className="mono" style={{height:24}}/>AWS</span><span className="source-mark"><img src="/logos/wall/circle.svg" alt="" style={{height:27}}/>Circle</span><span className="source-mark"><img src="/logos/wall/anthropic.svg" alt="" className="mono" style={{height:25}}/>Anthropic</span><span className="source-mark"><img src="/logos/wall/vercel.svg" alt="" className="mono" style={{height:24}}/>Vercel</span><span className="source-mark"><img src="/logos/wall/cloudflare.svg" alt="" style={{height:25}}/>Cloudflare</span></dd></div>
      <div className="source-row">
      <dt>On-chain sources</dt>
      <dd><span className="source-mark"><img src="/logos/wall/dune.svg" alt="" style={{height:28}}/>Dune</span><span className="source-mark"><img src="/logos/wall/base.svg" alt="" style={{height:25}}/>Base</span><span className="source-mark"><img src="/logos/wall/arbitrum.svg" alt="" style={{height:27}}/>Arbitrum</span><span className="source-mark"><img src="/logos/wall/metamask.svg" alt="" style={{height:26}}/>MetaMask</span><span className="source-mark"><img src="/logos/wall/tempo.svg" alt="" className="mono" style={{height:26}}/>Tempo</span></dd></div>
      <div className="source-row">
      <dt>Off-chain sources</dt>
      <dd><span className="source-mark"><img src="/logos/wall/coingecko.png" alt="" style={{height:27}}/>CoinGecko</span><span className="source-mark"><img src="/logos/protocols/x402.png" alt="" style={{height:25}}/>x402 Bazaar</span><span className="source-mark"><img src="/logos/wall/npm.svg" alt="" style={{height:22}}/>npm</span><span className="source-mark"><img src="/logos/wall/pypi.svg" alt="" style={{height:26}}/>PyPI</span><span className="source-mark"><img src="/logos/protocols/virtuals.png" alt="" style={{height:27}}/>Virtuals API</span></dd></div></dl></section>
      <section id="explore" className="explore wrap">
      <div className="heading">
      <h2>Inside the dashboard</h2>
      <a className="plain" href={DASHBOARD_URL}>Explore all protocols <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11"></path></svg></a></div>
      <div className="art cabinet" aria-label="Protocol explorer" role="group">

      <div className="stack-stage">
      <div className="deck" role="group" aria-label="Protocol cards">
      <div className="sheet p0" data-i="0" data-href={DASHBOARD_URL + "/x402"} aria-hidden="true">
 <span className="byline"><img className="glyph glyph-0" src="/logos/protocols/x402.png" alt=""/>x402</span><canvas aria-hidden="true" width="928" height="596"></canvas>
 <span className="fineprint">Agent payments</span></div>
      <div className="sheet p1" data-i="1" data-href={DASHBOARD_URL + "/erc-8004"} aria-hidden="true">
 <span className="byline"><img className="glyph glyph-1" src="/edition/identity.svg" alt=""/>ERC-8004</span><canvas aria-hidden="true" width="928" height="596"></canvas>
 <span className="fineprint">Agent identities</span></div>
      <div className="sheet p2" data-i="2" data-href={DASHBOARD_URL + "/virtuals-acp"} aria-hidden="true">
 <span className="byline"><img className="glyph glyph-2" src="/logos/protocols/virtuals.png" alt=""/>Virtuals ACP</span><canvas aria-hidden="true" width="928" height="596"></canvas>
 <span className="fineprint">Completed jobs</span></div>
      <div className="sheet p3" data-i="3" data-href={DASHBOARD_URL + "/tempo-mpp"} aria-hidden="true">
 <span className="byline"><img className="glyph glyph-3" src="/logos/protocols/tempo.svg" alt=""/>Tempo MPP</span><canvas aria-hidden="true" width="928" height="596"></canvas>
 <span className="fineprint">Payment channels</span></div>
      <div className="sheet p4" data-i="4" data-href={DASHBOARD_URL + "/olas"} aria-hidden="true">
 <span className="byline"><img className="glyph glyph-4" src="/logos/protocols/olas.png" alt=""/>Olas</span><canvas aria-hidden="true" width="928" height="596"></canvas>
 <span className="fineprint">Agent transactions</span></div>
      <button type="button" className="half" data-dir="-1" aria-label="Previous protocol"></button>
      <button type="button" className="half" data-dir="1" aria-label="Next protocol"></button></div></div>

      <div className="selection">

      <div className="selector">
      <div className="marks" role="group" aria-label="Choose a protocol">
      <button className="jump" type="button" aria-controls="protocol-content" aria-pressed="true" aria-label="x402" title="x402"><img className="glyph glyph-0" src="/logos/protocols/x402.png" alt=""/></button>
      <button className="jump" type="button" aria-controls="protocol-content" aria-pressed="false" aria-label="ERC-8004" title="ERC-8004"><img className="glyph glyph-1" src="/edition/identity.svg" alt=""/></button>
      <button className="jump" type="button" aria-controls="protocol-content" aria-pressed="false" aria-label="Virtuals ACP" title="Virtuals ACP"><img className="glyph glyph-2" src="/logos/protocols/virtuals.png" alt=""/></button>
      <button className="jump" type="button" aria-controls="protocol-content" aria-pressed="false" aria-label="Tempo MPP" title="Tempo MPP"><img className="glyph glyph-3" src="/logos/protocols/tempo.svg" alt=""/></button>
      <button className="jump" type="button" aria-controls="protocol-content" aria-pressed="false" aria-label="Olas" title="Olas"><img className="glyph glyph-4" src="/logos/protocols/olas.png" alt=""/></button></div>
<span className="folio-number" aria-hidden="true">01 / 05</span></div>

      <div id="protocol-content" aria-live="polite" aria-atomic="true">

      <div className="caption">
      <div className="caption-copy" aria-hidden="false">
      <h3>How do agents <em>pay?</em></h3>
      <p>Follow x402 transactions across chains and compare the facilitators that process them.</p></div>
      <div className="caption-copy" aria-hidden="true">
      <h3>Where do agents <em>register?</em></h3>
      <p>Track new ERC-8004 identities by day and compare registration totals across chains.</p></div>
      <div className="caption-copy" aria-hidden="true">
      <h3>How many jobs <em>get done?</em></h3>
      <p>Compare daily job completions on Virtuals ACP with the number of jobs created and funded.</p></div>
      <div className="caption-copy" aria-hidden="true">
      <h3>How active is <em>Tempo?</em></h3>
      <p>See daily payment channel events and the number of payer addresses on Tempo MPP.</p></div>
      <div className="caption-copy" aria-hidden="true">
      <h3>Where do agents <em>transact?</em></h3>
      <p>See weekly transaction counts for Olas agents and compare activity across chains.</p></div></div>

      <a className="protocol-link" href={DASHBOARD_URL + "/x402"}><span>Explore x402</span><svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11"></path></svg></a></div>
</div></div></section>
      <section className="build wrap">
      <h2>Use the data <em>in your own work.</em></h2>
      <p>Use our public JSON feeds or connect an AI agent via MCP.</p>
      <div className="actions">
      <a className="plain" href="/data">Read the API docs <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 10h15m-6-6 6 6-6 6"></path></svg></a>
      <a className="plain" href="/reports">Monthly reports <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 10h15m-6-6 6 6-6 6"></path></svg></a></div></section></main>
      </div>
      <Script src="/edition/home.js" strategy="afterInteractive" />
      <FooterSection />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(homepageJsonLd) }} />
    </>
  );
}
