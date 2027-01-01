import { buildMonthlyReport, isClosedMonth } from "@/lib/report-data";
import { getReportCatalog, reportMonths } from "@/lib/report-catalog";
import { research } from "@/lib/learn";
import { study } from "@/lib/ucp-study";
import { SITE_URL, SITE_NAME, SITE_DESCRIPTION } from "@/lib/seo";

export const revalidate = 3600;

function escXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function rfc822(dateStr: string): string {
  const d = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00Z` : dateStr);
  return Number.isNaN(d.getTime()) ? new Date().toUTCString() : d.toUTCString();
}

export async function GET() {
  const ctx = await getReportCatalog();
  const now = new Date();

  const reportItems = reportMonths(ctx)
    .filter(ym => isClosedMonth(ym, now))
    .map(ym => buildMonthlyReport(ym, ctx))
    .filter((r): r is NonNullable<typeof r> => r !== null)
    .map(r => {
      const lead = r.metrics.slice(0, 2).map(m => m.quotable).join(" ");
      return {
        title: `State of the Agent Economy — ${r.monthName}`,
        url: `${SITE_URL}/reports/${r.ym}`,
        date: r.publishedAt,
        summary: lead,
        category: "Monthly Report",
      };
    });

  const researchItems = [
    {
      title: study.title,
      url: `${SITE_URL}${study.path}`,
      date: study.revised || study.published,
      summary: study.finding,
      category: "Research",
    },
    {
      title: research.title,
      url: `${SITE_URL}${research.path}`,
      date: research.date,
      summary: research.summary,
      category: "Research",
    },
  ];

  const items = [...reportItems, ...researchItems].sort(
    (a, b) => Date.parse(b.date) - Date.parse(a.date),
  );

  const lastBuild = items[0] ? rfc822(items[0].date) : now.toUTCString();

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escXml(SITE_NAME)} — Research &amp; Monthly Reports</title>
    <link>${SITE_URL}</link>
    <description>${escXml(SITE_DESCRIPTION)}</description>
    <language>en</language>
    <lastBuildDate>${lastBuild}</lastBuildDate>
    <atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml" />
${items
  .map(
    item => `    <item>
      <title>${escXml(item.title)}</title>
      <link>${escXml(item.url)}</link>
      <guid isPermaLink="true">${escXml(item.url)}</guid>
      <pubDate>${rfc822(item.date)}</pubDate>
      <category>${escXml(item.category)}</category>
      <description>${escXml(item.summary)}</description>
    </item>`,
  )
  .join("\n")}
  </channel>
</rss>
`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
