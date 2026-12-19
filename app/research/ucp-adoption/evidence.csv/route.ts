import { scans, windows, study } from "@/lib/ucp-study";

export const dynamic = "force-static";
export function GET() {
  const rows = [
    ["week","detected_ucp","successful_scans","weekly_percent","four_weeks_apart_pp","prior_four_mean_percent","latest_four_mean_percent","means_change_pp","opposite_directions","source","edition"],
    ...scans.map((s, i) => {
      const w = windows[i - 7];
      return [s.date,s.ucp,s.scanned,s.rate,w ? w.rate - w.prior : "",w?.before ?? "",w?.after ?? "",
        w ? w.after - w.before : "",w?.opposite ?? "",study.source,study.published];
    }),
  ];
  return new Response(rows.map(r => r.join(",")).join("\r\n") + "\r\n", {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="agenteconomy-ucp-2026-12.csv"' },
  });
}
