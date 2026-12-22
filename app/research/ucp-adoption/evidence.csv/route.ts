import { compilation, radarLicense } from "@/lib/dataset-rights";
import { scans, windows, study, blocks, blockSize } from "@/lib/ucp-study";

export const dynamic = "force-static";
export function GET() {
  const rows = [
    ["week","detected_ucp","successful_scans","weekly_percent","four_weeks_apart_pp","prior_four_mean_percent","latest_four_mean_percent","means_change_pp","opposite_directions","source","edition","counts_credit","counts_license","calculations_by",
      "attempted_domains","block_start","block_mean_successful","block_mean_ucp","block_mean_weekly_percent","revision"],
    ...scans.map((s, i) => {
      const w = windows[i - 7];
      const block = blocks[Math.floor(i / blockSize)];
      return [s.date,s.ucp,s.scanned,s.rate,w ? w.rate - w.prior : "",w?.before ?? "",w?.after ?? "",
        w ? w.after - w.before : "",w?.opposite ?? "",study.source,study.published,"Cloudflare Radar",radarLicense,"AgentEconomy",
        s.attempted,block.rows[0].date,block.scanned,block.ucp,block.rate,study.revised];
    }),
  ];
  return new Response(rows.map(r => r.join(",")).join("\r\n") + "\r\n", {
    headers: { Link: `<${compilation("ucp").license}>; rel="license"`, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="agenteconomy-ucp-2026-12.csv"' },
  });
}
