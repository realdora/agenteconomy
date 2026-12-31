import "../stats.css";
import edition from "@/content/stats-guide-2026-12.json";
import { DASHBOARD_URL } from "@/lib/site-data";
import type { Metadata } from "next";
import { CitationButton } from "@/components/CitationButton";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ArrowRightIcon } from "@/components/icons/ArrowRightIcon";
import { FooterSection } from "@/components/landing/FooterSection";
import { HeaderSection } from "@/components/landing/HeaderSection";
import { StatChart } from "@/components/stats/StatChart";
import { payaiNote } from "@/lib/coverage-notes";
import { getProtocol } from "@/lib/protocol-data";
import { safeJsonLd } from "@/lib/seo";
import { getStatsContext, asOfLabel } from "@/lib/stats-data";
import { availableStatDocs, getStatDoc, isStatDocAvailable } from "@/lib/stats-registry";

const SITE = "https://agenteconomy.to";

type StatPageProps = { params: Promise<{ stat: string }> };

// Dynamic on purpose (same pattern as /reports/[month]): a gated page
// materializes the moment its feed lands, no deploy required. generateStaticParams
// prebuilds only the currently-available pages; the runtime isStatDocAvailable →
// notFound() guard in the page is the authoritative gate for everything else.
export const dynamicParams = true;

export async function generateStaticParams() {
  // Prebuild the pages whose feed is already present. Gated docs (awaiting a
  // not-yet-present feed) are omitted here and materialize on first request once
  // their feed lands — the runtime availability guard 404s them until then.
  const ctx = await getStatsContext();
  return availableStatDocs(ctx).map((doc) => ({ stat: doc.slug }));
}

export async function generateMetadata({ params }: StatPageProps): Promise<Metadata> {
  const { stat } = await params;
  const doc = getStatDoc(stat);
  if (!doc) return {};
  const canonical = `${SITE}/stats/${doc.slug}`;
  const titles: Record<string, string> = {
    "x402-transactions": "x402 transaction count, monthly trend and USD volume",
    "x402-daily-transactions": "Daily x402 transactions and 7-day totals",
    "virtuals-acp-activity": "Virtuals ACP data by contract and observation date",
  };
  const title = (titles[stat] ?? doc.question) + " | AgentEconomy";
  return {
    title,
    description: doc.seoDescription,
    alternates: { canonical },
    openGraph: {
      type: "article",
      url: canonical,
      siteName: "AgentEconomy",
      title,
      description: doc.seoDescription,
      images: [{ url: "/og.png?v=research1", width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: doc.seoDescription,
      images: ["/og.png?v=research1"],
      creator: "@realdora_eth",
    },
  };
}

export default async function StatPage({ params }: StatPageProps) {
  const { stat } = await params;
  const doc = getStatDoc(stat);
  if (!doc) notFound();

  const ctx = await getStatsContext();
  if (!isStatDocAvailable(doc, ctx)) notFound();
  const computed = doc.build(ctx);
  const payai = computed && payaiNote(doc.slug, ctx.data.x402?.payaiSolanaCoverage);
  const guide = doc.definition;
  const example = edition.find(q => q.slug === doc.slug);
  const webOnly = doc.sources.some(s => s.url === `${SITE}/web-sources.json`) &&
    !doc.sources.some(s => s.url === `${SITE}/data.json`);
  const feed = webOnly ? "/web-sources.json" : "/data.json";
  const stamp = computed ? asOfLabel(computed.asOf) : null;
  const protocol = doc.protocolSlug ? getProtocol(doc.protocolSlug) : null;
  // Related links are bidirectional at render time: the authored list plus any
  // page that lists THIS one. The authored graph turned out to be one-way —
  // newer pages linked to established ones, nothing linked back — which left
  // nine pages with only the hub as an inbound link, and the three pages Google
  // declined to index were all in that group. Deriving the reverse edges here
  // fixes every current asymmetry and makes future additions immune: listing an
  // established page from a new one links both directions automatically.
  const reverse = availableStatDocs(ctx).filter((d) => d.related.includes(doc.slug)).map((d) => d.slug);
  const related = [...new Set([...doc.related, ...reverse])]
    .filter((slug) => slug !== doc.slug)
    .map((slug) => getStatDoc(slug))
    .filter((d): d is NonNullable<typeof d> => Boolean(d))
    // Never link to a gated slug whose feed has not landed — its page 404s.
    .filter((d) => isStatDocAvailable(d, ctx))
    .slice(0, 6);

  const faq = [
    { q: doc.question, a: guide ?? computed?.answer ?? doc.seoDescription },
    ...(computed?.extraFaq ?? []),
    ...(guide ? [] : [{
      q: "Where do the figures come from?",
      a: "AgentEconomy publishes open data with sources and observation dates. Follow the links on this page to check the reporting period, units and coverage for each figure.",
    }]),
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      // These answer pages are the most-cited surface on the site, so they carry
      // the trust signals explicitly: when the figure was last recomputed
      // (dateModified, straight off the feed the answer is built from), who
      // measured it, and what it is derived from.
      {
        "@type": "WebPage",
        "@id": `${SITE}/stats/${doc.slug}#webpage`,
        url: `${SITE}/stats/${doc.slug}`,
        name: doc.question,
        description: doc.seoDescription,
        isPartOf: { "@id": `${SITE}/#website` },
        about: guide ? { "@type": "DefinedTerm", name: "Agent economy", description: guide }
          : { "@id": `${SITE}/data#catalog` },
        isBasedOn: doc.sources.map(source => source.url),
        ...(computed?.asOf ? { dateModified: computed.asOf } : {}),
        author: { "@id": `${SITE}/#founder` },
        publisher: { "@id": `${SITE}/#organization` },
        inLanguage: "en",
      },
      {
        "@type": "FAQPage",
        "@id": `${SITE}/stats/${doc.slug}#faq`,
        ...(computed?.asOf ? { dateModified: computed.asOf } : {}),
        mainEntity: faq.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${SITE}/stats/${doc.slug}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "AgentEconomy", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Stats", item: `${SITE}/stats` },
          { "@type": "ListItem", position: 3, name: doc.shortTitle, item: `${SITE}/stats/${doc.slug}` },
        ],
      },
    ],
  };

const citation = `AgentEconomy, “${doc.question}”, ${SITE}/stats/${doc.slug}${stamp ? `, figures as of ${stamp} (UTC)` : ""}.`;
  const rows = computed?.rows ?? [];
  const chart = computed?.chart;
  const hasChart = chart && chart.points.filter(p => Number.isFinite(p.value)).length >= 2;
  const lead = !guide && rows[0] && /^[>$≈\d]/.test(rows[0].value) ? rows[0] : null;
  // Keep the full dated answer for the API, citations and structured data.
  const datePrefix = stamp && `As of ${stamp}, `;
  const fullAnswer = computed?.answer ?? "";
  const summary = datePrefix && fullAnswer.startsWith(datePrefix)
    ? fullAnswer.slice(datePrefix.length).replace(/^[a-z](?!\d)/, letter => letter.toUpperCase())
    : fullAnswer;
  const rest = lead ? rows.slice(1) : rows;
  const gross = rest.find(row => row.label === "Gross transfer volume");
  const chains = rest.find(row => row.label === "Chains tracked");
  const x402Summary = doc.slug === "x402-transactions" && lead && gross && chains
    ? <p className="stat-answer">{gross.value} in gross transfers across {chains.value} chains. Each transaction ID counts once per provider per UTC day, including on Solana.</p>
    : null;
  const details = x402Summary ? rest.filter(row => row !== gross && row !== chains) : rest;
  const compact = !!lead && details.length <= 4;
  const isBazaar = doc.slug === "how-many-services-accept-x402";
  const dashboardPath = isBazaar ? "agent-supply#listings" : protocol?.slug ?? (doc.slug === "base-agentic-activity" ? "base-agentic" : "");
  const answer = computed ? <p className="stat-answer">{summary}</p> : (
    <p className="stat-answer">This figure is currently unavailable. Check the latest observation in{" "}
      <Link href="/data">the open dataset</Link>.
    </p>
  );
  const figure = lead && <div className="stat-lead">
    <div>{x402Summary ? "Cumulative x402 records" : lead.label}</div>
    <strong className={lead.value.length > 13 ? "long" : ""}>{lead.value}</strong>
    {lead.note && <small>{lead.note}</small>}
  </div>;
  const scanDate = isBazaar ? details[0]?.note : undefined;
  const facts = details.length > 0 && (
    <table className="stat-facts">
      <caption className={scanDate ? "stat-scan-date" : compact ? "sr-only" : ""}>
        {scanDate && details[0]?.observedAt ? <time dateTime={details[0].observedAt}>{scanDate}</time>
          : scanDate ?? (compact ? doc.shortTitle : "Breakdown")}
      </caption>
      <tbody>{details.map(row => (
        <tr key={row.label}>
          <th scope="row">{row.label}</th>
          <td>{row.value}{row.note && row.note !== scanDate && <small>{row.note}</small>}</td>
        </tr>
      ))}</tbody>
    </table>
  );
  const readings = computed && (
    <>
      {hasChart ? (
        <div className={"stat-snapshot" + (compact ? " short" : "")}>
          <div className="stat-summary">{figure}{x402Summary ?? (!compact && answer)}</div>
          <StatChart chart={chart} monthly={computed.monthlyChart} />
          {compact && facts}
        </div>
      ) : (
        <div className="stat-snapshot text-only">
          <div className="stat-summary">{figure}{x402Summary ?? (!isBazaar && answer)}</div>
          {facts}
        </div>
      )}
      {hasChart && !compact && facts}
    </>
  );

  return (
    <>
      <HeaderSection />
      <main id="overview" className="ae-route-page stat-page">
        <div className="stat-toolbar">
          <nav aria-label="Breadcrumb">
            <Link href="/stats"><ArrowRightIcon /> All stats</Link>
            <span>{doc.topic}</span>
          </nav>
          {stamp && <span>As of <time dateTime={computed?.asOf ?? undefined}>{stamp}</time></span>}
        </div>
        <header className="stat-intro">
          <h1>{doc.question}</h1>
          {guide ? <p className="stat-answer">{guide}</p> : !x402Summary && (!computed || (hasChart && compact)) && answer}
          {guide && <Link className="stat-link" href="/agentic-commerce">Explore agentic commerce data <ArrowRightIcon /></Link>}
        </header>

        {!guide && readings}
        {payai && <details className="stat-coverage">
          <summary>Some Solana transfers may be missing</summary>
          <p>{payai}</p>
        </details>}
        {doc.slug === "x402-transactions" && <p className="mb-8 text-[15px] text-[var(--muted)]">
          Repeat calls and tests can appear in the total. Gross transfers alone cannot establish merchant revenue.
          {" "}<Link className="underline underline-offset-4 text-[var(--green)]" href="/stats/x402-daily-transactions">See the last 60 days →</Link>
        </p>}
        {doc.slug === "x402-daily-transactions" && <Link className="stat-link mb-8" href="/stats/x402-transactions">See cumulative totals and monthly counts <ArrowRightIcon /></Link>}

        {example && <Link className="stat-edition-link" href={`/stats/guide#${example.anchor}`}>
          <span>December 2026 · {example.anchor.slice(1)} / {edition.length}</span>
          Read the full explanation <ArrowRightIcon />
        </Link>}

        <div className="stat-reading">
          <div className="stat-copy">
            {[...doc.sections, ...(computed?.sections ?? [])].map(section => (
              <article key={section.heading}>
                <h2>{section.heading}</h2>
                {section.body.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
              </article>
            ))}
            {guide && <article>
              <h2>One example from public blockchains</h2>
              {computed ? readings : answer}
            </article>}
            {!!computed?.extraFaq?.length && <article>
              <h2>Also asked</h2>
              {computed.extraFaq.map(item => (
                <details key={item.q}>
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </article>}
          </div>
          <aside>
            <div className="stat-reference">
              <h2>Sources</h2>
              <ul>
                {doc.sources.map(s => {
                  const external = !s.url.startsWith(SITE) && !s.url.startsWith("/");
                  return <li key={s.url}><a href={s.url} target={external ? "_blank" : undefined}
                    rel={external ? "noreferrer noopener" : undefined}>{s.label}<ArrowRightIcon /></a></li>;
                })}
              </ul>
              {!guide && <p><a href={feed}>{feed.slice(1)}</a>
                {computed?.usesMasumi && <> · <a href="/web-sources.json">web-sources.json</a></>}
              </p>}
              {doc.slug.startsWith("x402-") && <Link href="/learn/agent-transactions" className="stat-link">What counts as a transaction? <ArrowRightIcon /></Link>}
              {doc.slug === "which-agent-standards-are-actually-adopted" && <Link href="/research/ucp-adoption#evidence" className="stat-link">UCP across 24 weeks <ArrowRightIcon /></Link>}
              <Link href="/methodology" className="stat-link">How we measure <ArrowRightIcon /></Link>
            </div>
            <div className="stat-reference">
              <h2>Cite this page</h2>
              <p>{citation}</p>
              <CitationButton text={citation} />
            </div>
            <a className="ae-hero-cta" href={DASHBOARD_URL + "/" + dashboardPath}>
              {isBazaar ? "Explore Agent Supply in Dashboard" : protocol ? "Explore " + protocol.name + " in Dashboard" : "Open Dashboard"} <ArrowRightIcon />
            </a>
          </aside>
        </div>

        <section className="stat-related">
          <h2>Related questions</h2>
          <div>
            {related.map(r => <Link key={r.slug} href={`/stats/${r.slug}`}>{r.question}<ArrowRightIcon /></Link>)}
            {protocol && <Link href={`/${protocol.slug}`}>{protocol.name} protocol guide<ArrowRightIcon /></Link>}
          </div>
        </section>
      </main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <FooterSection />
    </>
  );
}
