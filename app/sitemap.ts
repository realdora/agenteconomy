import { study } from "@/lib/ucp-study";
import citations from "@/content/citations.json";
import {lessons, lessonUrl, research, updated as learnUpdated} from "@/lib/learn";
import type { MetadataRoute } from "next";

import { PROTOCOL_SLUGS } from "@/lib/protocol-data";
import { getStatsContext } from "@/lib/stats-data";
import { availableStatDocs } from "@/lib/stats-registry";
import { getDisclosures, commerceModified, commerceScan, RESEARCH_UPDATED } from "@/lib/commerce";
import { getReportCatalog, reportMonths, latestEdition } from "@/lib/report-catalog";

export const revalidate = 3600;
const BASE = "https://agenteconomy.to";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [ctx, disclosures, catalog] = await Promise.all([getStatsContext(), getDisclosures(), getReportCatalog()]);
  const updated = (stamp?: string) => {
    const time = stamp && Date.parse(stamp);
    return new Date(Math.max(time || 0, Date.parse(RESEARCH_UPDATED)));
  };

  // Gated stat pages are omitted until their feed is present (same guard the
  // route and hub use), so the sitemap never lists a URL that 404s.
  const stats = availableStatDocs(ctx);
  const months = reportMonths(catalog);

  const liveRoutes: MetadataRoute.Sitemap = [
    "",
    "/data",
    "/stats",
    ...PROTOCOL_SLUGS.map((s) => `/${s}`),
  ].map((path) => ({
    url: `${BASE}${path}`,
    lastModified: updated(ctx.data?.updatedAt),
    changeFrequency: "daily",
    priority: path === "" ? 1 : path === "/data" ? 0.6 : 0.8,
  }));

  liveRoutes.push({url: BASE + "/stats/guide", lastModified: new Date("2026-12-31"), priority: 0.8});

  for (const doc of stats) {
    liveRoutes.push({
      url: `${BASE}/stats/${doc.slug}`,
      lastModified: updated(doc.build(ctx)?.asOf ?? undefined),
    });
  }
  liveRoutes.push({
    url: BASE + "/agentic-commerce",
    lastModified: commerceModified(commerceScan(ctx.web?.standardsAdoption)?.date, disclosures?.[0].date),
    changeFrequency: "weekly",
  });

  liveRoutes.push(
    {url:BASE+"/data/usage-v1",lastModified:"2026-12-21"},
    {url:BASE+"/citations",lastModified:citations.reviewed},
    {url:BASE+"/learn",lastModified:learnUpdated},
    {url:BASE+"/research",lastModified:[study.revised,research.revised].sort().at(-1)},
    {url:BASE+study.path,lastModified:study.revised},
    {url:BASE+research.path,lastModified:research.revised},
    ...lessons.map(g=>({url:BASE+lessonUrl(g),lastModified:g.reviewed}))
  );

  const staticRoutes: MetadataRoute.Sitemap = ["/methodology", "/about"].map((path) => ({
    url: `${BASE}${path}`,
    lastModified: "2026-12-22",
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  const reportRoutes: MetadataRoute.Sitemap = months.map(month => ({url: `${BASE}/reports/${month}`, lastModified: latestEdition(catalog, month)!.publishedAt}));
  reportRoutes.push({url:`${BASE}/reports`, lastModified: catalog.updatedAt});
  return [...liveRoutes, ...reportRoutes, ...staticRoutes];
}
