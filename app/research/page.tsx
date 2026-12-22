import { HeaderSection } from "@/components/landing/HeaderSection";
import { FooterSection } from "@/components/landing/FooterSection";
import { research, stamp } from "@/lib/learn";
import { study } from "@/lib/ucp-study";
import { pageMetadata, safeJsonLd, SITE_URL } from "@/lib/seo";
import { CheckoutEvidence } from "./Figures";
import CartExample from "./ucp-adoption/CartExample";
import "./index.css";

const title = "Research on AI agents, payments and commerce";
const description = "Read original studies of AI shopping, agent payments and web adoption. Explore the evidence and download the data behind each finding.";
export const metadata = pageMetadata("/research", title + " | AgentEconomy", description);

const articles = [
  {
    path: study.path, date: study.published, topic: "AI shopping · UCP",
    title: study.title, headline: <>{study.headline[0]} <em>{study.headline[1]}</em></>,
    summary: study.finding,
    Figure: CartExample,
  },
  {
    path: research.path, date: research.date, topic: "Agentic commerce",
    title: research.title, headline: <>{research.headline[0]} <em>{research.headline[1]}</em></>,
    summary: "Shoppers say AI recommendations have led them to switch brands. What can we learn about those decisions from the orders retailers see?",
    Figure: CheckoutEvidence,
  },
];

function Arrow({ download = false }: { download?: boolean }) {
  return <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor"
    strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={download ? "M10 2v11m-4-4 4 4 4-4M3 13v4h14v-4" : "M2 10h15m-6-6 6 6-6 6"}/>
  </svg>;
}

export default function ResearchIndex() {
  const json = {
    "@context": "https://schema.org", "@type": "CollectionPage", name: title,
    description, url: SITE_URL + "/research",
    mainEntity: { "@type": "ItemList", itemListElement: articles.map((a, i) => ({
      "@type": "ListItem", position: i + 1, url: SITE_URL + a.path, name: a.title,
    })) },
  };
  return <>
    <HeaderSection />
    <main className="research-index" id="overview">
      <header className="ri-title">
        <h1>Research<span>.</span></h1>
        <p>Original studies on how AI agents shop and pay, with the data behind each finding.</p>
      </header>
      {articles.map(({ path, date, topic, title, headline, summary, Figure }) => (
        <article className="ri-story" key={path} aria-label={title}>
          <div className="ri-copy">
            <div className="ri-byline"><span>{topic}</span><time dateTime={date}>{stamp(date)}</time></div>
            <h2><a href={path}>{headline}</a></h2>
            <p>{summary}</p>
          </div>
          <div className="ri-figure"><Figure /></div>
          <div className="ri-actions">
            <a className="ri-read" href={path} aria-label={"Read the study — " + title}>Read the study <Arrow /></a>
            <a href={path + "/evidence.csv"} aria-label={"Download CSV — " + title} download><Arrow download />{path === study.path ? "Web scans CSV" : "Download CSV"}</a>
          </div>
        </article>
      ))}
      <nav className="ri-more" aria-label="Further reading">
        <a href="/methodology">How we measure <Arrow /></a>
        <a href="/reports">Monthly reports <Arrow /></a>
      </nav>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(json) }} />
    </main>
    <FooterSection />
  </>;
}
