import type { Metadata } from "next";
import { CitationButton } from "@/components/CitationButton";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ArrowRightIcon } from "@/components/icons/ArrowRightIcon";
import { FooterSection } from "@/components/landing/FooterSection";
import { HeaderSection } from "@/components/landing/HeaderSection";
import { StatChart } from "@/components/stats/StatChart";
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
  const title = `${doc.question} | AgentEconomy`;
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
  const guide = doc.definition;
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

  const context = (
    <section className="mt-20 space-y-14 max-w-3xl">
      {[...doc.sections, ...(computed?.sections ?? [])].map((section) => (
        <article key={section.heading} className="border-t border-[var(--line)] pt-9">
          <h2 className="font-display italic text-[var(--ink)] text-[26px] md:text-[30px] leading-[1.15] tracking-tight mb-6">
            {section.heading}
          </h2>
          <div className="space-y-5">
            {section.body.map((paragraph) => (
              <p key={paragraph} className="text-[#3e443c] text-[16.5px] leading-relaxed">
                {paragraph}
              </p>
            ))}
          </div>
        </article>
      ))}
    </section>
  );

  return (
    <>
      <HeaderSection />
      <main id="overview" className="ae-route-page reading">
        {/* Keep the definition independent of its narrower numerical example. */}
        <section className="ae-route-hero">
          <div>
            <div className="ae-route-kicker">
              <Link href="/stats" className="hover:text-[var(--green)] transition">/stats</Link>
            </div>
            <h1>{doc.question}</h1>
          </div>
          <Link href="/stats" className="ae-route-home-link">
            All stats
            <ArrowRightIcon />
          </Link>
        </section>

        {guide && <>
          <section className="mt-16 border-t border-[var(--line)] pt-12">
            <p className="text-[var(--ink)] text-[22px] leading-relaxed">{guide}</p>
            <Link className="inline-block mt-6 text-[#006f49] underline underline-offset-4" href="/agentic-commerce">Explore agentic commerce data →</Link>
          </section>
          {context}
        </>}
        <section className="mt-16 border-t border-[var(--line)] pt-12">
          {guide && <h2 className="text-2xl font-medium mb-5">One example from public blockchains</h2>}
          {computed ? (
            <>
              <p className="text-[var(--ink)] text-[22px] md:text-[26px] leading-relaxed max-w-4xl font-medium">
                {computed.answer}
              </p>
              {stamp ? (
                <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)]">
                  Updated as of <time dateTime={computed.asOf ?? undefined}>{stamp}</time> (UTC) · source:{" "}
                  <a href={feed} className="underline decoration-[#90998c] underline-offset-4 hover:text-[var(--green)] transition">
                    agenteconomy.to{feed}
                  </a>
                  {computed.usesMasumi && <> · <a className="underline underline-offset-4" href="/web-sources.json">web-sources.json (Masumi)</a></>}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-[#3e443c] text-[17px] leading-relaxed max-w-3xl">
              This figure is currently unavailable. Check the latest published observation in{" "}
              <Link href="/data" className="underline decoration-[#90998c] underline-offset-4 hover:text-[var(--green)] transition">
                the open dataset
              </Link>
              .
            </p>
          )}
        </section>

        {computed && computed.rows.length > 0 ? (
          <section className="mt-16">
            <table className="w-full max-w-3xl border-collapse text-left">
              <caption className="sr-only">{doc.shortTitle} — key figures</caption>
              <tbody>
                {computed.rows.map((row) => (
                  <tr key={row.label} className="border-t border-[var(--line)]">
                    <th scope="row" className="py-3.5 pr-6 font-normal text-[var(--muted)] text-[15px] align-top">
                      {row.label}
                    </th>
                    <td className="py-3.5 text-[var(--ink)] font-medium text-[17px] tabular-nums">
                      {row.value}
                      {row.note ? <span className="ml-3 font-mono text-[11px] text-[var(--muted)] font-normal">{row.note}</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : null}

        {computed?.chart ? <StatChart chart={computed.chart} /> : null}

        {!guide && context}

        {/* Extra FAQ (visible mirror of the JSON-LD beyond the headline answer) */}
        {computed?.extraFaq?.length ? (
          <section className="mt-20 border-t border-[var(--line)] pt-12 max-w-3xl">
            <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] mb-8">Also asked</div>
            <div className="space-y-8">
              {computed.extraFaq.map((item) => (
                <div key={item.q}>
                  <h3 className="text-[var(--ink)] font-medium text-[17px] tracking-tight mb-2.5">{item.q}</h3>
                  <p className="text-[#3e443c] text-[15.5px] leading-relaxed">{item.a}</p>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {/* Cite this page — a ready-made attribution string. These figures get
            quoted with no source or with the source mangled; handing over the
            exact wording is the cheapest way to be credited correctly. */}
        <section className="mt-20 border-t border-[var(--line)] pt-12 max-w-3xl">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] mb-6">Cite this page</div>
          <p className="text-[#3e443c] text-[14.5px] leading-relaxed">
            AgentEconomy, “{doc.question}”, agenteconomy.to/stats/{doc.slug}
            {stamp ? <>, figures as of {stamp} (UTC)</> : null}. {guide ? <Link className="underline underline-offset-4" href="/methodology">How we measure</Link> : <>Data from{" "}
            <a
              href={feed}
              className="underline decoration-[#90998c] underline-offset-4 hover:text-[var(--green)] transition"
            >
              agenteconomy.to{feed}
            </a>.</>}
          </p>
        <CitationButton text={`AgentEconomy, “${doc.question}”, https://agenteconomy.to/stats/${doc.slug}${stamp ? `, figures as of ${stamp} (UTC)` : ''}.`} />
        </section>

        {/* Sources */}
        <section className="mt-16 border-t border-[var(--line)] pt-12 max-w-3xl">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] mb-6">Sources</div>
          <ul className="space-y-2.5">
            {doc.sources.map((s) => (
              <li key={s.url}>
                <a
                  href={s.url}
                  target={s.url.startsWith(SITE) || s.url.startsWith("/") ? undefined : "_blank"}
                  rel={s.url.startsWith(SITE) || s.url.startsWith("/") ? undefined : "noreferrer noopener"}
                  className="text-[#3e443c] text-[14.5px] underline decoration-[#90998c] underline-offset-4 hover:text-[var(--green)] transition"
                >
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </section>

        {/* Related */}
        <section className="mt-20 border-t border-[var(--line)] pt-12 pb-4">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] mb-8">Keep digging</div>
          <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((r) => (
              <Link key={r.slug} href={`/stats/${r.slug}`} className="group block border-t border-[var(--line)] pt-4">
                <div className="text-[var(--ink)] font-medium text-[15.5px] tracking-tight mb-1.5 group-hover:text-[#006f49] transition">
                  {r.question}
                </div>
                <p className="text-[var(--muted)] text-[13px] leading-relaxed">{r.shortTitle}</p>
              </Link>
            ))}
            {protocol ? (
              <Link href={`/${protocol.slug}`} className="group block border-t border-[var(--line)] pt-4">
                <div className="text-[var(--ink)] font-medium text-[15.5px] tracking-tight mb-1.5 group-hover:text-[#006f49] transition">
                  {protocol.name} protocol guide
                </div>
                <p className="text-[var(--muted)] text-[13px] leading-relaxed">{protocol.tagline}</p>
              </Link>
            ) : null}
          </div>
        </section>
      </main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <FooterSection />
    </>
  );
}
