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
  note: string;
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

// Nested quotation marks echo the fine lines of the home page ribbon.
function Quotation() {
  return (
    <svg className="ref-quote" viewBox="0 0 249 138" aria-hidden="true" fill="none" stroke="currentColor">
      {[0, 112].map(x => (
        <g key={x} transform={`translate(${x} 0) skewX(-10)`}>
          {Array.from({ length: 19 }, (_, i) => (
            <path key={i} strokeWidth="1.15" opacity={1 - i * .032}
              d={`M${76 + i} ${8 + i * 1.65} C${49 + i * 1.35} ${8 + i * 1.65} ${31 + i * 2} ${27 + i} ${31 + i * 2} 51
                C${31 + i * 2} ${79 - i * .72} ${54 + i} ${94 - i * 1.35} ${80 + i * .4} ${88 - i * 1.65}
                Q${71 + i * 1.25} ${111 - i * 1.45} ${36 + i * 2.4} ${126 - i * 2.6}
                C${84 + i * .7} ${123 - i * 2} ${120 - i * 1.1} ${84 - i * 1.4} ${120 - i * 1.1} 50
                Q${120 - i * 1.1} ${8 + i * 1.65} ${76 + i} ${8 + i * 1.65}Z`} />
          ))}
        </g>
      ))}
    </svg>
  );
}

function CitationRow({ item }: { item: Citation }) {
  const { publisher, logo, id, url, title, note } = item;
  return (
    <li id={id}>
      <a className="ref-row" href={url} target="_blank" rel="noopener noreferrer">
        <span className={`ref-publisher cite-${id}`}>
          {logo ? <img src={`/edition/${logo.file}`} alt={publisher} width={logo.width} height={logo.height} /> : publisher}
        </span>
        <div className="ref-copy">
          <h3>{title}</h3>
          <p>{note}</p>
        </div>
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
            <div>
              <h1>Who cites <em>our data?</em></h1>
              <p>See how researchers, journalists and developers use AgentEconomy data. Reprints and follow-ups appear with the original study or article.</p>
            </div>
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
            <p>Each entry links to the original source. A citation does not imply a partnership or endorsement.</p>
            <a href="/methodology">How we measure →</a>
          </div>
        </div>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(structured) }} />
      </main>
      <FooterSection />
    </>
  );
}
