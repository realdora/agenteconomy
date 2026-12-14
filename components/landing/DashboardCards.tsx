import { DASHBOARD_URL } from "@/lib/site-data";

const cards = [
  {
    art: "payments", title: "Payments", source: "x402",
    logos: ["/logos/protocols/x402.png"], path: "/x402", link: "Explore x402",
    question: <>How do agents <em>pay?</em></>,
    summary: "Follow x402 transactions across chains and compare the facilitators that process them.",
  },
  {
    art: "jobs", title: "Jobs", source: "Virtuals ACP",
    logos: ["/logos/protocols/virtuals.png"], path: "/virtuals-acp", link: "Explore Virtuals ACP",
    question: <>How many jobs <em>get done?</em></>,
    summary: "Compare daily job completions on Virtuals ACP with the number of jobs created and funded.",
  },
  {
    art: "adoption", title: "Web adoption", source: "Cloudflare Radar",
    logos: ["/logos/wall/cloudflare.svg"], path: "/standards-adoption", link: "Explore standards adoption",
    question: <>How ready is <em>the web?</em></>,
    summary: "See how many sites show signs of UCP, x402 and other standards in Cloudflare Radar’s weekly scan.",
  },
  {
    art: "identities", title: "Identities", source: "ERC-8004",
    logos: ["/edition/identity.svg"], path: "/erc-8004", link: "Explore ERC-8004",
    question: <>Where do agents <em>register?</em></>,
    summary: "Track new ERC-8004 identities by day and compare registration totals across chains.",
  },
  {
    art: "developers", title: "Developer activity", source: "npm + PyPI",
    logos: ["/logos/wall/npm.svg", "/logos/wall/pypi.svg"], path: "/demand-developers#developer-activity", link: "Explore SDK downloads",
    question: <>Which SDKs <em>stand out?</em></>,
    summary: "Compare average weekly downloads of agent and payment SDKs on npm and PyPI.",
  },
  {
    art: "demand", title: "AI demand", source: "OpenRouter",
    logos: ["/logos/wall/openrouter.svg"], path: "/demand-developers#ai-demand", link: "Explore model usage",
    question: <>How busy are <em>AI models?</em></>,
    summary: "Follow the number of tokens processed daily on OpenRouter over the past 7 or 30 days.",
  },
] as const;

function Marks({ logos }: { logos: readonly string[] }) {
  return logos.length === 1 ? <img className="glyph" src={logos[0]} alt="" /> : (
    <span className="paired-marks">
      {logos.map(src => <img className="glyph" key={src} src={src} alt="" />)}
    </span>
  );
}

export function DashboardCards() {
  const first = cards[0];
  return (
    <div className="art cabinet" aria-label="Dashboard explorer" role="group">
      <div className="stack-stage">
        <div className="deck" role="group" aria-label="Dashboard cards">
          {cards.map(({ art, path, title, source, logos, link }, i) => (
            <div className="sheet" key={art} data-art={art} data-layer={i} data-href={DASHBOARD_URL + path}
              data-title={title} data-link={link} aria-hidden="true">
              <span className="byline"><Marks logos={logos} />{source}</span>
              <canvas aria-hidden="true" width="928" height="596" />
              <span className="fineprint">{title}</span>
            </div>
          ))}
          <button type="button" className="half" data-dir="-1" aria-label="Previous card" />
          <button type="button" className="half" data-dir="1" aria-label="Next card" />
        </div>
      </div>
      <div className="selection">
        <div className="selector">
          <div className="marks" role="group" aria-label="Choose a dashboard topic">
            {cards.map(({ art, title, source, logos }, i) => (
              <button key={art} className="jump" type="button" aria-controls="card-content" aria-pressed={i === 0}
                aria-label={title + " · " + source} title={title + " · " + source}>
                <Marks logos={logos} />
              </button>
            ))}
          </div>
          <span className="folio-number" aria-hidden="true">01 / {String(cards.length).padStart(2, "0")}</span>
        </div>
        <div id="card-content" aria-live="polite" aria-atomic="true">
          <div className="caption">
            {cards.map(({ art, question, summary }, i) => (
              <div key={art} className="caption-copy" aria-hidden={i !== 0}>
                <h3>{question}</h3>
                <p>{summary}</p>
              </div>
            ))}
          </div>
          <a className="protocol-link" href={DASHBOARD_URL + first.path}>
            <span>{first.link}</span>
            <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M4 16 16 4M5 4h11v11" />
            </svg>
          </a>
        </div>
      </div>
    </div>
  );
}
