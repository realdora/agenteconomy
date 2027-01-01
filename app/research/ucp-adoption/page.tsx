import { HeaderSection } from "@/components/landing/HeaderSection";
import { FooterSection } from "@/components/landing/FooterSection";
import { CitationButton } from "@/components/CitationButton";
import { ReportNotify } from "@/components/ReportNotify";
import { pageMetadata, SITE_URL, safeJsonLd } from "@/lib/seo";
import {
  scans, study, changes, windows, last, day, pct, delta, count, opening, middle, closing,
  strongestClose, aboveClose, trough, adjusted, growth, recovery, coverage, sensitivity, loss,
} from "@/lib/ucp-study";
import CartExample from "./CartExample";
import ScanChart from "./ScanChart";
import { compilation, radarInput, radarLicense, usage } from "@/lib/dataset-rights";
import Compare from "./Compare";
import "./study.css";

export const metadata = pageMetadata(study.path, study.title + " | AgentEconomy", study.finding);
const url = SITE_URL + study.path;
const csv = study.path + "/evidence.csv";
const citation = `AgentEconomy. “${study.title}” December 19, 2026. Revised December 31, 2026. Analysis of Google’s UCP checkout and reporting rules. Appendix based on Cloudflare Radar scans, July 6–December 14, 2026. ${url}`;

export default function UcpStudy() {
  const json = {
    "@context": "https://schema.org", "@graph": [
      { "@type": "Article", headline: study.title, description: study.finding, mainEntityOfPage: url,
        author: { "@id": SITE_URL + "/#organization" }, datePublished: study.published, dateModified: study.revised,
        citation: [study.protocol, study.cart, study.example, study.shopper, study.checkout, study.reporting,
          study.eligibility, study.shopify, study.source, study.sample], about: { "@id": url + "#data" } },
      { "@type": "Dataset", "@id": url + "#data", name: "UCP detection in weekly Cloudflare Radar scans",
        description: "Weekly UCP detections, attempted and successful scans, eight-week means and changes in detection rates.",
        temporalCoverage: "2026-07-06/2026-12-14", isBasedOn: radarInput, url, ...compilation("ucp"),
        distribution: { "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: SITE_URL + csv } },
    ],
  };
  return <>
    <HeaderSection />
    <main id="overview" className="ae-route-page ucp-study">
      <nav><a href="/research">← All research</a></nav>
      <div className="ucp-hero">
        <header>
          <div className="ucp-byline">AgentEconomy · <time dateTime={study.published}>Dec 19, 2026</time> · Revised <time dateTime={study.revised}>Dec 31</time></div>
          <h1>{study.headline[0]} <em>{study.headline[1]}</em></h1>
          <h2 id="what-is-ucp">What is UCP?</h2>
          <p>{study.definition}</p>
          <p>Suppose a shopper chooses two red T-shirts in Google’s AI Mode. Each costs $25. When they click a link to the store’s website, the page opens with both shirts already in the cart. Google calls this a <a href={study.cart}>cart transfer</a>.</p>
          <p><strong>Did the shopper spend $50 or leave empty-handed?</strong> Google’s <a href={study.reporting}>cart transfer report</a> can’t answer that question. It counts the click that opened the store’s website. The store handles checkout, so the answer is in its order records.</p>
          <a href="#handoff">Compare checkout options ↓</a>
        </header>
        <CartExample />
      </div>
      <article>
        <section className="ucp-body" id="handoff">
          <header><span>Checkout</span><h2>How Google counts a $50 sale</h2></header>
          <div>
            <p>In the US, <a href={study.shopper}>Google offers two ways to pay</a>. For eligible products from participating stores, shoppers can check out directly on Google. Shoppers can also follow a link to a store’s website to pay. Even within one store, the options can vary by product.</p>
            <p>Assume the shopper buys both shirts for $50 before tax. Here’s <a href={study.reporting}>what the retailer sees in Google’s reports</a> depending on where the shopper pays.</p>
            <table className="ucp-routes">
              <caption className="sr-only">How the retailer and Google record the same $50 purchase at two different checkouts</caption>
              <thead><tr><th scope="col">Where the shopper pays</th><th scope="col">Store website</th><th scope="col">Google</th></tr></thead>
              <tbody>
                <tr><th scope="row">Store orders</th><td>1 paid order</td><td>1 paid order</td></tr>
                <tr><th scope="row">Clicks in Google’s report</th><td>1 click to the store</td><td>1 click on Buy</td></tr>
                <tr><th scope="row">Purchases in Google’s UCP report</th><td>Not tracked</td><td>1 purchase</td></tr>
              </tbody>
            </table>
            <p>When shoppers <a href={study.checkout}>check out on Google</a>, Google records both the click on Buy and the completed purchase. For orders placed on the store’s website, “Not tracked” means Google’s report has no purchase data. The store still sold two shirts.</p>
            <p><strong>Google’s purchase count can rise while the store’s sales stay flat.</strong> Imagine ten customers each buy the same two shirts. Eight pay on Google and two finish on the store’s website. Next week ten customers buy the same shirts, all on Google. Google’s UCP purchase count rises from eight to ten, a 25% increase. The store sells twenty shirts both weeks.</p>
            <p>To find out whether the store sold more, count paid orders and items across both checkouts. Adding Google’s ten purchases to the store’s ten orders would count the same sales twice.</p>
          </div>
        </section>

        <section className="ucp-body">
          <header><span>Inside the cart</span><h2>What the retailer learns from a cart</h2></header>
          <div>
            <p>A visit to a product page tells the retailer that someone looked at a shirt. A cart sent through <a href={study.protocol}>UCP</a> tells the retailer which shirt the shopper selected and how many they want.</p>
            <p>In <a href={study.example}>Google’s example</a>, the store receives a product ID and a quantity of two. It checks the price and availability, creates a cart with two red T-shirts and sends Google a link to that cart. That’s why the shopper can go straight to checkout without having to select the shirts again.</p>
            <p>By the time the shopper arrives on the site, they’ve already made a choice. The <a href={study.cart}>list Google sends</a> leaves out the alternatives they considered and why they picked the red shirt.</p>
          </div>
        </section>

        <section className="ucp-body">
          <header><span>Product eligibility</span><h2>Why a subscription changes where shoppers pay</h2></header>
          <div>
            <p>Consider a coffee roaster on Shopify that offers a bag of beans for sale on Google. Under <a href={study.shopify}>Shopify’s checkout rules</a>, a customer can buy a single bag on Google. To have the same beans delivered every month, the customer needs to subscribe on the roaster’s website.</p>
            <p>That distinction matters when we count stores that support UCP. <a href={study.eligibility}>Google lets retailers</a> accept carts on their own sites and decide separately which products shoppers can buy on Google.</p>
            <p>The <a href="#scan-appendix">Cloudflare scans we analyzed</a> can detect a sign that the store supports UCP. They cannot tell us whether the subscription qualifies for checkout or how many bags the roaster sold.</p>
          </div>
        </section>

        <section className="ucp-body ucp-meaning">
          <header><span>Measuring sales</span><h2>Which items did the shopper actually buy?</h2></header>
          <div>
            <p>Suppose the shopper removes one red shirt on the store’s website and buys the other. The retailer received a $50 cart from Google and made a $25 sale. Using the cart value would double the sales figure. Using only Google’s purchase count would miss the sale entirely.</p>
            <p>A store can keep the cart number it creates for Google and link it to the final order number. For each paid order, compare the items and quantities in the original cart with those on the receipt. Count that order once. Record items added at the store separately and deduct refunds when reporting what the store kept.</p>
            <p>If the link between the cart and the order is missing, mark the outcome as unknown. The customer may have paid on another device. Treating every missing match as an abandoned cart would understate sales whenever that happens.</p>
            <p><strong>The retailer can verify that the shopper selected a shirt in AI Mode and paid $25 for it on the store’s website.</strong> The receipt alone can’t tell us <a href="/research/who-checked-out#limits">whether the shopper would have bought the shirt without AI</a>.</p>
          </div>
        </section>
      </article>
      <section id="evidence">
        <h2>Sources and assumptions</h2>
        <p>We reviewed Google’s documentation for <a href={study.cart}>cart transfers</a>, <a href={study.checkout}>checkout on Google</a> and <a href={study.reporting}>Merchant Center reports</a>. The two shirts and their prices come from <a href={study.example}>Google’s sample cart</a>. The checkout outcomes and the example with ten customers are hypothetical. We have no retailer order data to estimate how often shoppers complete a purchase.</p>
        <p><a href="#scan-appendix">See the separate analysis of 24 weekly website scans ↓</a></p>
        <h2>Cite this research</h2>
        <p>{citation}</p><CitationButton text={citation} />
        <h2 id="scan-appendix">Appendix · How often did sites show signs of UCP?</h2>
        <p>We looked at a different question here. How many domain names showed a public sign of UCP in a weekly scan? That can change even when no store changes its checkout. These scans do not tell us how many sales appeared as clicks.</p>
        <details className="ucp-appendix">
          <summary>Why fewer detections do not mean 20% of stores dropped UCP</summary>
          <p>A domain is a site name, such as example.com. One business can use several. We divided 24 weekly scans into three eight-week periods. Cloudflare detected UCP on an average of {count(opening.ucp)} domains per week in the first period, {count(middle.ucp)} in the second and {count(closing.ucp)} in the third. The final period’s weekly average was {loss.toFixed(1)}% lower than the average for the first eight weeks.</p>
          <ScanChart />
          <p>Cloudflare successfully scanned {coverage.toFixed(1)}% more domains per week in the final period than in the first. The average share of those domains showing UCP fell from {pct(opening.rate)} to {pct(closing.rate)}. Each bar represents one week. Each line marks an eight-week average. We weight weeks equally and use unrounded values to calculate changes. The same domain can appear in several weekly scans.</p>
          <p>In {aboveClose} of the first eight weeks, the count exceeded even the highest weekly count in the final period ({count(strongestClose)}). The <a href={study.sample}>sites in the sample</a> can change from week to week. We can’t tell from the totals whether a store removed UCP or simply dropped out of the sample.</p>
          <p>The rebound of {recovery.toFixed(1)}% compares the final period with the middle one. One unusually low week accounts for much of it. Cloudflare detected UCP on {count(trough.ucp)} domains in the week of {day(trough.date)}. Excluding that week would put the rebound at {growth(adjusted.ucp, closing.ucp).toFixed(1)}%. Our figures include all 24 weeks.</p>
        </details>
        <p>Weekly counts from <a href={study.source}>Cloudflare Radar</a>, July 6 to December 14, 2026, under <a href={radarLicense}>CC BY-NC 4.0</a>. AgentEconomy calculated the rates, averages and differences. <a href={usage + "#ucp"}>Reuse terms</a> · <a href="/stats/which-agent-standards-are-actually-adopted">Latest scan</a></p>
        <a className="ae-hero-cta" href={csv} download>Download the 24 web scans ↓</a>
      <details>
        <summary>Compare all nine time windows</summary>
        <p>Each row compares the end of the series with the start. The same weeks recur across rows. The last column shows the change in the average detection rate in percentage points.</p>
        <table>
          <caption className="sr-only">Change from the first to the final period of equal length</caption>
          <thead><tr><th>Weeks</th><th>Scans</th><th>Detections</th><th>Rate</th></tr></thead>
          <tbody>{sensitivity.map(row => <tr key={row.weeks}>
            <th scope="row">{row.weeks}</th><td>+{row.scans.toFixed(1)}%</td>
            <td>−{Math.abs(row.detections).toFixed(1)}%</td><td>{delta(row.points)} pp</td>
          </tr>)}</tbody>
        </table>
      </details>
        <details><summary>All 24 weekly scans</summary>
          <table><caption className="sr-only">Weekly UCP observations, 2026</caption>
            <thead><tr><th>Week</th><th>UCP</th><th>Scanned</th><th>Rate</th></tr></thead>
            <tbody>{scans.map(s => <tr key={s.date}><th scope="row">{day(s.date)}</th>
              <td>{s.ucp.toLocaleString("en-US")}</td><td>{s.scanned.toLocaleString("en-US")}</td><td>{pct(s.rate)}</td></tr>)}</tbody>
          </table>
        </details>
        <details>
          <summary>Why a one-month comparison can point the other way</summary>
          <p>The rate fell from {pct(last.prior)} on Nov 16 to {pct(last.rate)} on Dec 14. Nov 16 was the highest week in that stretch. Averaging the first four weeks and the last four instead gives a rise from {pct(last.before)} to {pct(last.after)}. The two methods disagreed in {changes} of {windows.length} overlapping comparisons. Try changing the end date below.</p>
          <Compare />
        </details>
      </section>
      <ReportNotify kind="research" />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(json) }} />
    </main>
    <FooterSection />
  </>;
}
