import { citationLogo } from "@/lib/citation-logo";
import { HeaderSection } from "@/components/landing/HeaderSection";
import { FooterSection } from "@/components/landing/FooterSection";
import citations from "@/content/citations.json";
import { pageMetadata, safeJsonLd, SITE_URL } from "@/lib/seo";
import "./citations.css";

const title = "Citations of AgentEconomy data | Research and reporting";
const description = "Explore AgentEconomy data in research by Coinbase Institutional, Rothschild & Co Asset Management and Sygnum Bank, news coverage and developer tools.";
export const metadata = pageMetadata("/citations", title, description);

type Citation = {
  id: string;
  publisher: string;
  url: string;
  title: string;
  published?: string;
  updated?: string;
  person?: boolean;
  label?: string;
  related?: { label: string; links: { name: string; url: string }[] };
  logo?: { file: string; width: number; height: number };
};

const groups: { id: string; name: string; entries: Citation[] }[] = [
  { id: "research", name: "Institutional research", entries: citations.coverage },
  { id: "media", name: "Media & analysis", entries: citations.media },
  { id: "community", name: "Data & tools", entries: citations.community },
];
const entries = groups.flatMap(group => group.entries);
const structured = {
  "@context": "https://schema.org",
  "@type": "CollectionPage",
  url: SITE_URL + "/citations",
  name: title,
  description,
  isPartOf: { "@id": SITE_URL + "/#website" },
  dateModified: citations.reviewed,
  mainEntity: {
    "@type": "ItemList",
    numberOfItems: entries.length,
    itemListElement: entries.map((entry, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: {
        "@type": "CreativeWork",
        url: entry.url,
        name: entry.title,
        publisher: { "@type": entry.person ? "Person" : "Organization", name: entry.publisher },
        datePublished: entry.published,
        dateModified: entry.updated,
      },
    })),
  },
};

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
});

function PublicationDate({ item }: { item: Citation }) {
  const date = item.published ?? item.updated;
  if (!date) return <span className="ref-date">{item.label ?? "Live tool"}</span>;
  const format = date.length === 7 ? new Intl.DateTimeFormat("en-US", {
    month: "short", year: "numeric", timeZone: "UTC",
  }) : dateFormat;
  return <span className="ref-date">
    {item.updated && "Updated "}<time dateTime={date}>{format.format(new Date(date))}</time>
  </span>;
}

// The two Os in the wordmark double as closing quotation marks.
function Quotation() {
  return (
    <svg className="ref-quote" viewBox="0 0 202 142" aria-hidden="true">
      <circle className="ref-dot" cx="101" cy="12" r="8" fill="currentColor" />
      {[0, 106].map((x, i) => (
        <g key={x} transform={`translate(${x} 0)`} fill={i ? "currentColor" : "var(--ink)"}>
          <path d="M92 65C92 43 75 23 48 23C22 23 4 41 4 67C4 92 21 110 46 110Q52 110 58 108Q50 122 24 135Q21 138 27 138C69 132 92 101 92 65Z" />
          <g transform={`translate(${i ? 42 : 54} 66)`}>
            <path className="ref-eyes" d="M-12 -8v16M12 -8v16" stroke="var(--paper)" strokeWidth="13" strokeLinecap="round" />
          </g>
        </g>
      ))}
    </svg>
  );
}

function CitationRow({ item }: { item: Citation }) {
  const { publisher, logo, id, url, title } = item;
  return (
    <li id={id}>
      <a className="ref-row" href={url} target="_blank" rel="noopener noreferrer">
        <span className={`ref-publisher cite-${id}`}>
          {logo ? <img src={citationLogo(logo.file)} alt={publisher} width={logo.width} height={logo.height} /> : publisher}
        </span>
        <h3 className="ref-copy">{title}</h3>
        <PublicationDate item={item} />
        <svg className="ref-arrow" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M4 16 16 4M5 4h11v11" />
        </svg>
        <span className="sr-only">Opens original source in a new tab</span>
      </a>
      {item.related && (
        <div className="ref-related">
          <span>{item.related.label}</span>
          {item.related.links.map(link => (
            <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">
              {link.name} <span aria-hidden="true">↗</span><span className="sr-only"> (opens in a new tab)</span>
            </a>
          ))}
        </div>
      )}
    </li>
  );
}

export default function Citations() {
  return (
    <>
      <HeaderSection />
      <main className="edition references" id="overview">
        <div className="wrap">
          <header className="ref-intro">
            <h1>Who cites <em>our data?</em></h1>
            <Quotation />
          </header>
          <nav className="ref-index" aria-label="Citation categories">
            {groups.map(group => <a href={"#" + group.id} key={group.id}>{group.name} <span>↓</span></a>)}
          </nav>
          {groups.map(({ id, name, entries }) => (
            <section key={id} className="ref-section" aria-labelledby={id}>
              <div className="ref-heading">
                <h2 id={id} tabIndex={-1}>{name}</h2>
                <span>{entries.length} sources</span>
              </div>
              <ul>
                {entries.map(item => <CitationRow key={item.id} item={item} />)}
              </ul>
            </section>
          ))}
          <div className="ref-foot">
            <p>Citations imply neither partnership nor endorsement.</p>
            <a href="/methodology">How we measure →</a>
          </div>
        </div>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(structured) }} />
      </main>
      <FooterSection />
    </>
  );
}
