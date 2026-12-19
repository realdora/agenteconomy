import { HeaderSection } from "@/components/landing/HeaderSection";
import { FooterSection } from "@/components/landing/FooterSection";
import { CitationButton } from "@/components/CitationButton";
import { pageMetadata, SITE_URL, safeJsonLd } from "@/lib/seo";
import { scans, study, changes, windows, last, day, pct, delta } from "@/lib/ucp-study";
import Compare from "./Compare";
import "./study.css";

export const metadata = pageMetadata(study.path, "UCP adoption across 24 weeks of web scans | AgentEconomy", study.finding);
const url = SITE_URL + study.path;
const csv = study.path + "/evidence.csv";
const citation = `AgentEconomy. “${study.title}” December 19, 2026. Cloudflare Radar scans, July 6–December 14, 2026. ${url}`;

export default function UcpStudy() {
  const json = {
    "@context": "https://schema.org", "@graph": [
      { "@type": "Article", headline: study.title, description: study.finding, mainEntityOfPage: url,
        author: { "@id": SITE_URL + "/#organization" }, datePublished: study.published, dateModified: study.published,
        citation: study.source, about: { "@id": url + "#data" } },
      { "@type": "Dataset", "@id": url + "#data", name: "UCP detection in weekly Cloudflare Radar scans",
        description: "Weekly UCP detections, successful scans and comparisons in percentage points.",
        temporalCoverage: "2026-07-06/2026-12-14", isBasedOn: study.source, url,
        distribution: { "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: SITE_URL + csv } },
    ],
  };
  return <>
    <HeaderSection />
    <main id="overview" className="ae-route-page ucp-study">
      <nav><a href="/learn">← Learn</a> / Original research</nav>
      <div className="ucp-hero">
        <header>
          <div className="ucp-byline">AgentEconomy · <time dateTime={study.published}>Dec 19, 2026</time></div>
          <h1>Is UCP adoption <em>slowing?</em></h1>
          <p>The share of scanned sites showing Google’s Universal Commerce Protocol fell from {pct(last.prior)} to {pct(last.rate)} in four weeks. Yet the four-week average rose from {pct(last.before)} to {pct(last.after)}. Which trend would you report?</p>
          <a href="#evidence">See all 24 observations ↓</a>
        </header>
        <Compare />
      </div>
      <div className="ucp-body">
        <aside><strong>{changes} <em>of</em> {windows.length}</strong><p>comparisons changed direction when we switched methods.</p></aside>
        <article>
          <h2>One unusually high week changed the answer</h2>
          <p>Cloudflare detected UCP on 7,011 of 117,800 successfully scanned domains in the week of November 16. At {pct(last.prior)}, this was the highest rate in the final eight scans. In the week of December 14 the rate was {pct(last.rate)}, a drop of {Math.abs(last.rate - last.prior).toFixed(2)} percentage points.</p>
          <p>The other three weeks in the first period were lower. Counting all eight observations, the weekly average went from {pct(last.before)} to {pct(last.after)} ({delta(last.after - last.before)} percentage points). These data alone cannot establish a lasting slowdown.</p>
          <h2>How often does this happen?</h2>
          <p>For each possible ending week we compared the final scan with the one four weeks earlier. Then we compared the mean of the last four weekly rates with the preceding four. The methods gave opposite directions for comparisons through the weeks of {windows.filter(w => w.opposite).map(w => day(w.date)).join(", ")}.</p>
          <p>Adjacent comparisons share seven observations. These are {windows.length} ways to read the same 24 weeks of scans. They cannot tell us the probability of a reversal in a new sample.</p>
          <h2>What a scan can tell us</h2>
          <p>Each rate divides domains with a UCP signal by successfully scanned domains that week. Cloudflare’s sample can change. A failed scan gives us no answer about support, and a detected signal cannot establish whether anyone completed a purchase.</p>
          <p>For an example of what counts as a completed purchase, see <a href="/learn/agent-transactions">what an agent transaction records</a>. Our <a href="/research/who-checked-out">review of seven company announcements</a> follows the evidence from referral to payment.</p>
        </article>
      </div>
      <section id="evidence">
        <h2>Check the numbers</h2>
        <p>Source <a href={study.source}>Cloudflare Radar · Agent Readiness</a> · July 6 to December 14, 2026. We kept the original counts for this edition. The <a href="/stats/which-agent-standards-are-actually-adopted">latest web scan</a> updates separately.</p>
        <a className="ae-hero-cta" href={csv} download>Download the evidence ↓</a>
        <details><summary>All 24 weekly scans</summary>
          <table><caption className="sr-only">Weekly UCP observations, 2026</caption>
            <thead><tr><th>Week</th><th>UCP</th><th>Scanned</th><th>Rate</th></tr></thead>
            <tbody>{scans.map(s => <tr key={s.date}><th scope="row">{day(s.date)}</th>
              <td>{s.ucp.toLocaleString("en-US")}</td><td>{s.scanned.toLocaleString("en-US")}</td><td>{pct(s.rate)}</td></tr>)}</tbody>
          </table>
        </details>
        <h2>Cite this research</h2>
        <p>{citation}</p><CitationButton text={citation} />
      </section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(json) }} />
    </main>
    <FooterSection />
  </>;
}
