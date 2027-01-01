import { ArchiveMark, IssuePrint } from "@/components/reports/Print";
import { pageJsonLd, pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import Link from "next/link";

import { ArrowRightIcon } from "@/components/icons/ArrowRightIcon";
import { FooterSection } from "@/components/landing/FooterSection";
import { HeaderSection } from "@/components/landing/HeaderSection";
import { ReportNotify } from "@/components/ReportNotify";
import { buildMonthlyReport, isClosedMonth, monthName, nextMonthYm } from "@/lib/report-data";
import { getReportCatalog, reportMonths } from "@/lib/report-catalog";

const SITE = "https://agenteconomy.to";


export const metadata: Metadata = pageMetadata(
  "/reports", "State of the Agent Economy · Monthly Reports | AgentEconomy",
  "Monthly reports on x402 payments, agent registrations and agent-to-agent jobs. Read the observations, coverage notes and methodology for each edition.",
);

export default async function ReportsIndex() {
  const ctx = await getReportCatalog();
  const now = new Date();
  const [latest, ...archive] = reportMonths(ctx)
    .filter(ym => isClosedMonth(ym, now))
    .map(ym => buildMonthlyReport(ym, ctx))
    .filter(report => report !== null);

  const list = {
    mainEntity: {
      "@type": "ItemList",
      itemListElement: [latest, ...archive].filter(Boolean).map((r, i) => ({
        "@type": "ListItem", position: i + 1, url: `${SITE}/reports/${r.ym}`,
        name: `State of the Agent Economy — ${r.monthName}`,
      })),
    },
  };
  const payments = latest?.metrics.find(m=>m.id==="x402Txs");
  const volume = latest?.metrics.find(m=>m.id==="x402Volume");
  return (
    <>
      <HeaderSection />
      <main id="overview" className="journal archive">
        <header className="archive-title">
          <h1>Monthly <em>reports</em></h1>
          <p>On-chain payments, registrations and transactions.</p>
        </header>
        {latest && (
          <Link className="latest" href={`/reports/${latest.ym}`}>
            <div className="lead">
              <div className="eyebrow">Latest report</div>
              <h2>{latest.monthName}</h2>
              <p>{payments && volume
                ? `We tracked ${payments.value} x402 records and ${volume.value} in gross transfers.`
                : latest.metrics[0].quotable}</p>
              <span className="read-issue">Read report <ArrowRightIcon /></span>
            </div>
            <IssuePrint month={latest.ym} />
          </Link>
        )}
        {archive.length > 0 && (
          <section aria-labelledby="archive-title" className="past">
            <h2 id="archive-title">Previous reports</h2>
            <div className="issue-row columns" aria-hidden="true">
              <span>Month</span><span>x402 transactions</span><span>x402 volume</span><span>New ERC-8004 registrations</span>
            </div>
            {archive.map(r=>(
              <Link key={r.ym} href={`/reports/${r.ym}`} className="issue-row">
                <h3><ArchiveMark month={r.ym} />{r.monthName}</h3>
                {["x402Txs","x402Volume","ercRegistrations"].map((id,i)=>(
                  <span key={id}><span className="sr-only">{["x402 transactions", "x402 volume", "ERC-8004 registrations"][i]} </span>
                    {r.metrics.find(m=>m.id===id)?.value ?? "—"}
                  </span>
                ))}
                <ArrowRightIcon />
              </Link>
            ))}
          </section>
        )}
        <aside className="archive-notes">
          <h2>About the series</h2>
          <div>
            <p>We publish each report once the month and its final reporting weeks have closed. Each edition keeps the observations used at publication. Coverage can change between months, so check the notes before comparing figures.</p>
            <div className="ref-links">
              <Link href="/methodology">Methodology</Link>
              <a href="/monthly-reports.json">Monthly data (JSON)</a>
            </div>
          </div>
        </aside>
        <ReportNotify nextMonth={latest ? monthName(nextMonthYm(latest.ym)) : undefined} />
      </main>
      <FooterSection />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: pageJsonLd("CollectionPage", "/reports", metadata, list) }} />
    </>
  );
}
