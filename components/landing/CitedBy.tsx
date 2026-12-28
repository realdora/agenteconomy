import { citationLogo } from "@/lib/citation-logo";
import citations from "@/content/citations.json";

const publishers = [...citations.coverage, ...citations.media];
const featured = citations.featured.map(id => {
  const item = publishers.find(entry => entry.id === id);
  if (!item?.logo) throw new Error(`Missing featured citation ${id}`);
  return { ...item, logo: item.logo };
});

export function CitedBy() {
  return (
    <section className="citations wrap" aria-labelledby="cited-title">
      <div className="citation-heading">
        <h2 id="cited-title">Cited by</h2>
        <a href="/citations">View all citations
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M2 10h15m-6-6 6 6-6 6" />
          </svg>
        </a>
      </div>
      <div className="citation-marks">
        {featured.map(({ id, publisher, url, title, logo }) => (
          <a key={id} className={`cite-${id}`} href={url} target="_blank" rel="noopener noreferrer"
            title={`${publisher} · ${title}`} aria-label={`${publisher} · ${title} (opens in a new tab)`}>
            <img src={citationLogo(logo.file)} alt={publisher} width={logo.width} height={logo.height} />
          </a>
        ))}
      </div>
    </section>
  );
}
