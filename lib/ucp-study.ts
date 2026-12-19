import observations from "@/content/ucp-2026-12.json";

// A fixed edition. The rolling feed loses its oldest observation each week.
// Keep unrounded percentages until the final presentation.
export const scans = observations.map(row => ({ ...row, rate: 100 * row.ucp / row.scanned }));
const mean = (from: number, to: number) => scans.slice(from, to).reduce((n, d) => n + d.rate, 0) / (to - from);
export const windows = scans.slice(7).map(({ date, rate }, i) => {
  const prior = scans[i + 3].rate;
  const before = mean(i, i + 4);
  const after = mean(i + 4, i + 8);
  return { date, prior, rate, before, after, opposite: (after - before) * (rate - prior) < 0 };
});
export const last = windows[windows.length - 1];
export const changes = windows.filter(d => d.opposite).length;
export const study = {
  path: "/research/ucp-adoption",
  published: "2026-12-19",
  title: "Is UCP adoption slowing?",
  finding: `In ${changes} of ${windows.length} overlapping comparisons, the change in UCP detection across two dates had the opposite sign to the change in four-week averages.`,
  source: "https://developers.cloudflare.com/api/radar/agent-readiness/methods/summary/",
};
export const pct = (n: number) => n.toFixed(2) + "%";
export const delta = (n: number) => (n > 0 ? "+" : "") + n.toFixed(2).replace("-", "−");
export const day = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
