import { readFile } from "node:fs/promises";
import { ImageResponse } from "next/og";
import { ShareImage } from "@/components/reports/ShareImage";
import { getReportCatalog } from "@/lib/report-catalog";
import { isClosedMonth, isValidYm } from "@/lib/report-data";
import { shareDetails } from "@/lib/report-share";

export async function GET(_: Request, { params }: { params: Promise<{ month: string; version: string }> }) {
  const { month, version } = await params;
  const match = /^([1-9]\d{0,7})\.png$/.exec(version);
  if (!match || !isValidYm(month) || month < "2026-06" || !isClosedMonth(month, new Date())) {
    return new Response(null, { status: 404 });
  }
  const catalog = await getReportCatalog();
  const edition = catalog.reports[month]?.revisions.find(e => e.revision === Number(match[1]));
  if (!edition) return new Response(null, { status: 404 });
  const details = shareDetails(edition);
  const [geist, mono, denton] = await Promise.all([
    readFile(new URL("../../../../og.png/Geist-640.ttf", import.meta.url)),
    readFile(new URL("../../../../og.png/GeistMono-430.ttf", import.meta.url)),
    readFile(new URL("../../../../og.png/Denton-Regular.ttf", import.meta.url)),
  ]);
  return new ImageResponse(
    ShareImage(details),
    { width:1200,height:630,fonts:[{name:"Geist",data:geist},{name:"Mono",data:mono},{name:"Denton",data:denton}],
      headers:{"Content-Type":"image/png","Cache-Control":"public, max-age=3600, s-maxage=86400",
        "Content-Disposition":`inline; filename="agenteconomy-${month}-ed${edition.revision}.png"`} }
  );
}
