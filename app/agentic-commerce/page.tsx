import { FooterSection } from "@/components/landing/FooterSection";
import { HeaderSection } from "@/components/landing/HeaderSection";
import { study } from "@/lib/ucp-study";
import { commerceScan, getDisclosures, commerceModified } from "@/lib/commerce";
import { getActivityWeb } from "@/lib/activity-feed";
import { asOfLabel, fmt } from "@/lib/stats-data";
import { DASHBOARD_URL } from "@/lib/site-data";
import { safeJsonLd, SITE_URL, pageMetadata, GUIDE_PATH } from "@/lib/seo";
import "../styles/research.css";

export const revalidate = 3600;
const path = "/agentic-commerce";
const title = "Agentic Commerce Data | AgentEconomy";
const description = "Compare what merchants and payment networks report about AI shopping with weekly web scans. Each figure links to its source and reporting period.";
export const metadata = pageMetadata(path, title, description);

export default async function Commerce() {
  const [web, entries] = await Promise.all([getActivityWeb(), getDisclosures()]);
  // Keep serving the last good page while a feed is unreachable.
  if (!web || !entries) throw new Error("Commerce feeds unavailable");
  const scan = commerceScan(web?.standardsAdoption);
  const collection = {
    "@context": "https://schema.org",
    "@type": "CollectionPage", name: title, description, url: SITE_URL + path,
    isPartOf: { "@id": SITE_URL + "/#website" },
    publisher: { "@id": SITE_URL + "/#organization" },
    dateModified: commerceModified(scan?.date, entries?.[0].date),
    ...(entries && { mainEntity: {
      "@type": "ItemList", name: "Company disclosures", numberOfItems: entries.length,
      itemListElement: entries.map((r, i) => ({
        "@type": "ListItem", position: i+1, url: SITE_URL + path + "#" + r.id,
        item: {
          "@type": "CreativeWork", name: r.title, url: r.url, datePublished: r.date,
          about: { "@type": "Organization", name: r.company },
          description: [r.period, r.fact, r.limit].join(" · "),
        },
      })),
    }}),
  };
  return <>
    <HeaderSection />
    <main id="overview" className="ae-route-page commerce-research">
      <section className="ae-route-hero">
        <div>
          <div className="ae-route-kicker"><a href={GUIDE_PATH}>The agent economy</a> / Commerce</div>
          <h1>Agentic commerce</h1>
          <p>AI agents can help people find products, place orders and pay. We track what merchants and payment networks report, alongside the standards websites support.</p>
        </div>
        <a className="ae-hero-cta" href={DASHBOARD_URL + path}>Open Dashboard <span aria-hidden="true">↗</span></a>
      </section>
      <section className="research-scan" aria-labelledby="web-scan">
        <div>
          <h2 id="web-scan">Web adoption</h2>
          <p><a href="https://radar.cloudflare.com/ai-insights">Cloudflare Radar ↗</a> · <a href="/data/usage-v1#web">CC BY-NC 4.0</a>{scan && <> · <time dateTime={scan.date}>{asOfLabel(scan.date)}</time></>}</p>
        </div>
        <div>
          {scan ? <>
            <dl>{scan.checks.map(({name,value}) => <div key={name}><dt>{name}</dt><dd>{fmt(value)}</dd></div>)}</dl>
            <p>Each count shows domains detected in the weekly scan. Checks can overlap. UCP can include partial implementations. These figures do not measure orders. <a href="/stats/which-agent-standards-are-actually-adopted">How the scan works →</a></p>
          </> : <p>The weekly scan is unavailable. <a href="/web-sources.json">Check the source data ↗</a></p>}
        </div>
      </section>
      <section className="research-records" aria-labelledby="reports">
        <div className="research-heading">
          <div><h2 id="reports">Company disclosures</h2>
          <p>Companies report at different intervals. A gap means we have no new report for that period. Figures cover different activities and cannot be added together.</p></div>
          {entries && <a href="/commerce-disclosures.json">View JSON ↗</a>}
        </div>
        {entries ? entries.map(r => <article id={r.id} key={r.id}>
          <div className="source-label"><strong>{r.company}</strong>
            <span>Published <time dateTime={r.date}>{asOfLabel(r.date)}</time></span>
          </div>
          <div className="source-detail">
            <div className="source-period">{r.type} · {r.period}</div>
            <h3>{r.title}</h3>
            <p>{r.fact}</p>
            <p className="source-limit">{r.limit}</p>
            <a href={r.url} aria-label={`Read the ${r.company} announcement from ${r.date}`}>Original announcement ↗</a>
          </div>
        </article>) : <p>Company disclosures are temporarily unavailable. <a href={DASHBOARD_URL + path}>Check the dashboard ↗</a></p>}
      </section>
      <div className="research-links"><a href={study.path}>{study.title} →</a><a href="/research/who-checked-out">How AI shapes what we buy →</a><a href="/methodology">How we measure →</a><a href="/data">Explore the data API →</a></div>
    </main>
    <FooterSection />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(collection) }} />
  </>;
}
