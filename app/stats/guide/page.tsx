import type {Metadata} from "next";
import Link from "next/link";
import {HeaderSection} from "@/components/landing/HeaderSection";
import {FooterSection} from "@/components/landing/FooterSection";
import {pageMetadata, safeJsonLd} from "@/lib/seo";
import entries from "@/content/stats-guide-2026-12.json";
import {GuideContents} from "./GuideContents";
import "./guide.css";

const url = "https://agenteconomy.to/stats/guide";
const title = "The agent economy, explained in 26 questions";
const description = "How big is the agent economy? What can agents pay for? Read 26 answers with dated examples, counting methods and original sources.";
export const metadata: Metadata = pageMetadata("/stats/guide", title + " | AgentEconomy", description);

function prose(text: string) {
  return text.split("**").map((part, i) => i % 2 ? <strong key={i}>{part}</strong> : part);
}

function PackageTable({rows}: {rows: string[][]}) {
  return <table>
    <caption className="sr-only">Estimated downloads per week by package and registry</caption>
    <thead><tr>{rows[0].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{rows.slice(1).map(([name, registry, number]) =>
      <tr key={name + registry}><th scope="row">{name}</th><td>{registry}</td><td>{number}</td></tr>
    )}</tbody>
  </table>;
}

// This edition stays tied to the archived observations. The live pages keep
// their own feed dates and availability checks, including during a delay.
export default function GuidePage() {
  const schema = {
    "@context": "https://schema.org", "@type": "Article", headline: title, description, url,
    datePublished: "2026-12-31", inLanguage: "en", author: {"@id": "https://agenteconomy.to/#organization"},
    isPartOf: {"@id": "https://agenteconomy.to/#website"},
    hasPart: entries.map(q => ({
      "@type": "WebPageElement", "@id": url + "#" + q.anchor, name: q.question,
      text: q.paragraphs.join("\n\n").replaceAll("**",""),
      citation: q.sources.map(s => s.url),
    })),
  };
  return <>
    <HeaderSection />
    <main id="overview" className="ae-route-page sg-reader">
      <header className="sg-intro">
        <p><Link href="/stats">Stats</Link> · 26 questions · <time dateTime="2026-12-31">31 December 2026</time></p>
        <h1>The agent economy, <em>explained</em></h1>
        <p>Examples use the December 29 archive, plus Olas’s December 31 disclosure. Each answer gives its own observation dates.</p>
      </header>
      <div className="sg-layout">
        <GuideContents entries={entries.map(({anchor,label,topic}) => ({anchor,label,topic}))} />
        <div className="sg-articles">
          {entries.map(q => <article key={q.slug} id={q.anchor} tabIndex={-1} aria-labelledby={q.anchor + "-title"}>
            <div className="sg-topic">{q.anchor.slice(1)} / {entries.length}<span>{q.topic}</span></div>
            <h2 id={q.anchor + "-title"}>{q.question}</h2>
            {q.paragraphs.map(p => <p key={p}>{prose(p)}</p>)}
            {q.table && <PackageTable rows={q.table} />}
            <div className="sg-more">
              <details>
                <summary>Sources &amp; method <span>{q.sources.length}</span></summary>
                <div className="sg-evidence">
                  <h3>{q.period}</h3>
                  <p>{prose(q.method)}</p>
                  <p className="sg-fields">{q.fields}</p>
                  <ul>{q.sources.map(s => <li key={s.url}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}<span aria-hidden="true"> ↗</span></a>
                  </li>)}</ul>
                </div>
              </details>
              <Link prefetch={false} href={"/stats/" + q.slug} aria-label={"Live stats for " + q.label}>Live stats <span aria-hidden="true">→</span></Link>
            </div>
          </article>)}
          <div className="sg-end"><a href="#overview">Back to top ↑</a><Link href="/stats">All stats →</Link></div>
        </div>
      </div>
    </main>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html: safeJsonLd(schema)}} />
    <FooterSection />
  </>;
}
