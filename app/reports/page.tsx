import { ArchiveRibbon, IssuePrint } from "@/components/reports/Print";
import type { Metadata } from "next";
import Link from "next/link";

import { ArrowRightIcon } from "@/components/icons/ArrowRightIcon";
import { FooterSection } from "@/components/landing/FooterSection";
import { HeaderSection } from "@/components/landing/HeaderSection";
import { buildMonthlyReport, isClosedMonth } from "@/lib/report-data";
import { getReportCatalog, reportMonths } from "@/lib/report-catalog";

const SITE = "https://agenteconomy.to";


export const metadata: Metadata = {
  title: "State of the Agent Economy — monthly reports | agent economy",
  description:
    "The monthly on-chain report on the agent economy: x402 payments, registrations, and agent-to-agent commerce — free to cite with attribution.",
  alternates: { canonical: `${SITE}/reports` },
  openGraph: { type: "website", url: `${SITE}/reports`, title: "State of the Agent Economy — monthly reports", description: "Fixed monthly editions with source observations, coverage notes and comparable growth rates." },
  twitter: {
    card: "summary_large_image",
    title: "State of the Agent Economy — monthly reports",
    description: "A monthly, on-chain-measured report on the agent economy. Free to cite with attribution.",
    creator: "@realdora_eth",
  },
};

export default async function ReportsIndex() {
  const ctx = await getReportCatalog();
  const now = new Date();
  const [latest, ...archive] = reportMonths(ctx)
    .filter(ym => isClosedMonth(ym, now))
    .map(ym => buildMonthlyReport(ym, ctx))
    .filter(report => report !== null);

  const payments = latest?.metrics.find(m=>m.id==="x402Txs");
  const volume = latest?.metrics.find(m=>m.id==="x402Volume");
  return (
    <>
      <HeaderSection />
      <main id="overview" className="journal archive">
        <header className="archive-title">
          <h1>Monthly <em>reports</em></h1>
          <p>Each month we measure how agents pay, register and transact on public blockchains.</p>
        </header>
        {latest && (
          <Link className="latest" href={`/reports/${latest.ym}`}>
            <div className="lead">
              <div className="eyebrow">Latest report</div>
              <h2>{latest.monthName}</h2>
              <p>{payments && volume
                ? `x402 settled ${payments.value} tracked transactions worth ${volume.value} in stablecoins.`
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
            {archive.map((r,i)=>(
              <Link key={r.ym} href={`/reports/${r.ym}`} className="issue-row">
                <h3><ArchiveRibbon index={i} />{r.monthName}</h3>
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
      </main>
      <FooterSection />
    </>
  );
}
