import { shareDetails } from "@/lib/report-share";
import { ShareReport } from "@/components/reports/ShareReport";
import { IssuePrint } from "@/components/reports/Print";
import { fmt, usd } from "@/lib/stats-data";
import { Observations } from "@/components/reports/Observations";
import { PrintButton } from "@/components/reports/PrintButton";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ArrowRightIcon } from "@/components/icons/ArrowRightIcon";
import { FooterSection } from "@/components/landing/FooterSection";
import { HeaderSection } from "@/components/landing/HeaderSection";
import { ReportNotify } from "@/components/ReportNotify";
import { asOfLabel, buildMonthlyReport, isClosedMonth, isValidYm, monthName, nextMonthYm } from "@/lib/report-data";
import { safeJsonLd } from "@/lib/seo";
import { latestEdition, bundledReports, getReportCatalog, reportMonths } from "@/lib/report-catalog";
import { getCoverage } from "@/lib/coverage-feed";
import { CitationButton } from "@/components/CitationButton";

const SITE = "https://agenteconomy.to";

type ReportPageProps = { params: Promise<{ month: string }> };

// Dynamic on purpose: when a new month closes and the pipeline has its data,
// the report route starts existing — no deploy required. Invalid or not-yet-
// closed months 404 below.
export const dynamicParams = true;

export function generateStaticParams() {
  return reportMonths(bundledReports).map(month => ({ month }));
}

export async function generateMetadata({ params }: ReportPageProps): Promise<Metadata> {
  const { month } = await params;
  if (!isValidYm(month) || month < "2026-06" || !isClosedMonth(month, new Date())) return {};
  const edition = latestEdition(await getReportCatalog(), month);
  if (!edition) return {};
  const share = shareDetails(edition);
  const { title, url: canonical } = share;
  const description = share.text.replace("\n", " · ");
  // The title already names the month, so search results lead with the findings.
  const summary = share.feature?.facts ?? description;
  // Keep the shared URL canonical. Crawlers in Preview can check the staged image.
  const base = process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}` : SITE;
  const image = { url: base + share.image, width: 1200, height: 630, alt: share.alt };
  return {
    title,
    description: summary,
    alternates: { canonical },
    openGraph: {
      type: "article",
      url: canonical,
      siteName: "AgentEconomy",
      title,
      description,
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image], creator: "@realdora_eth" },
  };
}

export default async function MonthlyReportPage({ params }: ReportPageProps) {
  const { month } = await params;
  if (!isValidYm(month) || !isClosedMonth(month, new Date())) notFound();

  const ctx = await getReportCatalog();
  const report = buildMonthlyReport(month, ctx, await getCoverage());
  const edition = latestEdition(ctx, month);
  if (!report || !edition) notFound();
  const share = shareDetails(edition);

  const months = reportMonths(ctx).filter(ym=>isClosedMonth(ym, new Date()));
  const index = months.indexOf(month);
  const newer = months[index - 1], older = months[index + 1];
  const stamp = asOfLabel(report.asOf);
  const canonical = `${SITE}/reports/${report.ym}`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Report",
        "@id": `${canonical}#report`,
        headline: `State of the Agent Economy — ${report.monthName}`,
        url: canonical,
        // This date identifies the fixed edition, not the live feed refresh.
        datePublished: report.publishedAt,
        dateModified: report.publishedAt,
        image: SITE + share.image,
        author: { "@type": "Person", name: "realdora", url: "https://x.com/realdora_eth" },
        publisher: { "@id": `${SITE}/#organization` },
        about: "on-chain AI agent economy activity",
        isBasedOn: `${SITE}/monthly-reports.json`,
        inLanguage: "en",
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "agent economy", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Reports", item: `${SITE}/reports` },
          { "@type": "ListItem", position: 3, name: report.monthName, item: canonical },
        ],
      },
    ],
  };

  const metricNotes = [...new Set(report.metrics.flatMap(m => m.note ? [m.note] : []))];
  const citation = `agent economy, State of the Agent Economy — ${report.monthName}, edition ${report.revision}. ${canonical}`;
  const [name, year] = report.monthName.split(" ");
  const icons: Record<string,string> = {
    x402Txs: "x402.png", x402Volume: "x402.png", ercRegistrations: "identity.svg", acpMemos: "virtuals.png",
    baseTransactions: "base-agentic.svg", olasTransactions: "olas.png", tempoEvents: "tempo.svg",
  };
  return (
    <>
      <HeaderSection />
      <main id="overview" className="journal report">
        <div className="article-actions">
          <Link href="/reports"><ArrowRightIcon /> Monthly reports</Link>
          <div><a href="#cite">Cite report</a><PrintButton /><ShareReport details={share} /></div>
        </div>
        <article>
          <header className="report-title">
            <div>
              <p className="eyebrow">State of the Agent Economy</p>
              <h1>{name} <em>{year}</em></h1>
              <p className="edition-date">Edition {report.revision} <span>·</span> Frozen <time dateTime={report.asOf}>{stamp}</time> UTC</p>
            </div>
            <IssuePrint month={month} />
          </header>
          <section className="readings" aria-labelledby="readings-title">
            <h2 id="readings-title">The month in numbers</h2>
            <table>
              <caption className="sr-only">Measured figures for {report.monthName} and comparable changes from the previous month</caption>
              <thead>
                <tr><th scope="col">Metric</th><th scope="col">{name}</th><th scope="col">Prior month</th><th scope="col"><abbr title="Month over month">MoM</abbr></th></tr>
              </thead>
              <tbody>
                {report.metrics.map(m => {
                  const comparable = m.momPct !== null && m.comparison;
                  return (
                    <tr key={m.id} data-metric={m.id}>
                      <th scope="row">
                        <div>
                          {icons[m.id] && <img width="23" height="23" src={`/edition/${icons[m.id]}`} alt="" />}
                          <span>{m.label}{m.note && <sup><a href={`#note-${metricNotes.indexOf(m.note)+1}`} aria-label={`Note ${metricNotes.indexOf(m.note)+1}`}>{metricNotes.indexOf(m.note)+1}</a></sup>}</span>
                        </div>
                      </th>
                      <td>{m.value}</td>
                      <td>{comparable ? (m.unit==="USD" ? usd : fmt)(comparable.value) : "—"}</td>
                      <td className={m.momPct===null || m.momPct===0 ? "neutral" : m.momPct>0 ? "gain" : "loss"}>
                        {m.momPct===null ? "—" : (m.momPct > 0 ? "+" : "") + m.momPct + "%"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="table-key">MoM compares matching coverage with the previous month. A dash means no comparable figure is available. <a href="#coverage">Coverage notes</a></p>
          </section>
          <Observations metrics={report.metrics} />
          <section className="spread" id="coverage">
            <h2>Coverage notes</h2>
            <div>
              <ol>{metricNotes.map((note,i)=><li id={`note-${i+1}`} key={note}>{note}</li>)}</ol>
              {report.coverageNotes.length > 0 && (
                <ul>{report.coverageNotes.map((note,i)=><li key={i}>{note}</li>)}</ul>
              )}
              <details>
                <summary>How we measure</summary>
                <p>Daily totals require observations for every day of the month. Weekly totals include complete weeks starting in the month. Each metric keeps its own unit. We leave incomplete measures out of the report and compare only matching scopes across fixed editions.</p>
                <Link href="/methodology">Full methodology</Link>
              </details>
              <details>
                <summary>Edition history</summary>
                <p>{report.revisionNote}</p>
                <div className="ref-links">
                  <a href={`https://github.com/realdora/agenteconomy/tree/${report.source.commit}`}>Source revision ↗</a>
                  <a href="/monthly-reports.json">Monthly data and source hashes (JSON)</a>
                </div>
              </details>
            </div>
          </section>
          <section className="spread" id="cite">
            <h2>Cite this report</h2>
            <div>
              <blockquote>{citation}</blockquote>
              <CitationButton text={citation} />
              <details>
                <summary>Individual figures for citation</summary>
                {report.metrics.map(m=><p key={m.id}>{m.quotable}</p>)}
              </details>
            </div>
          </section>
          <ReportNotify nextMonth={months[0] ? monthName(nextMonthYm(months[0])) : undefined} />
        </article>
        <nav className="siblings" aria-label="Report editions by month">
          {older && <Link rel="prev" href={`/reports/${older}`}><ArrowRightIcon /> {monthName(older)}</Link>}
          {newer && <Link rel="next" href={`/reports/${newer}`}>{monthName(newer)} <ArrowRightIcon /></Link>}
        </nav>
      </main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <FooterSection />
    </>
  );
}
