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
export const pct = (n: number) => n.toFixed(2) + "%";
export const count = (n: number) => Math.round(n).toLocaleString("en-US");
export const growth = (from: number, to: number) => 100 * (to / from - 1);

// Equal length, consecutive blocks use every week once. A domain can
// appear in multiple scans. These are weekly means, never unique sites.
function summarize(rows: typeof scans) {
  const average = (key: "attempted" | "scanned" | "ucp" | "rate") =>
    rows.reduce((total, row) => total + row[key], 0) / rows.length;
  return { rows, attempted: average("attempted"), scanned: average("scanned"),
    ucp: average("ucp"), rate: average("rate") };
}
export const blockSize = 8;
export const blocks = [0, 1, 2].map(n => summarize(scans.slice(n * blockSize, (n + 1) * blockSize)));
export const [opening, middle, closing] = blocks;
export const recovery = growth(middle.ucp, closing.ucp);
export const loss = -growth(opening.ucp, closing.ucp);
export const coverage = growth(opening.scanned, closing.scanned);
export const regainedShare = 100 * (closing.ucp - middle.ucp) / (opening.ucp - middle.ucp);
export const trough = middle.rows.reduce((a,b) => a.ucp < b.ucp ? a : b);
export const adjusted = summarize(middle.rows.filter(row => row.date !== trough.date));
export const strongestClose = Math.max(...closing.rows.map(row => row.ucp));
export const aboveClose = opening.rows.filter(row => row.ucp > strongestClose).length;

// Vary both ends together, from four weeks up to half of the series.
// This is a sensitivity check on the same observations.
export const sensitivity = Array.from({ length: scans.length / 2 - 3 }, (_, i) => {
  const weeks = i + 4;
  const start = summarize(scans.slice(0, weeks));
  const end = summarize(scans.slice(-weeks));
  return { weeks, detections: growth(start.ucp, end.ucp), scans: growth(start.scanned, end.scanned),
    points: end.rate - start.rate };
});
const headline = ["Why an AI-assisted sale", "can look like a click"];
const google = "https://developers.google.com/merchant/ucp";
export const study = {
  path: "/research/ucp-adoption",
  published: "2026-12-19",
  revised: "2026-12-31",
  headline,
  title: headline.join(" "),
  definition: "The Universal Commerce Protocol (UCP) is an open standard that gives AI assistants and online stores a common way to exchange product details, fill a cart and place an order. Each store chooses which steps it supports.",
  finding: "The Universal Commerce Protocol (UCP) lets shoppers fill a cart on Google and pay on a store’s website. Google’s cart transfer report can’t tell a sale from an abandoned cart.",
  cart: google + "/guides/overview/cart-overview",
  example: google + "/implementation/2026-04-08/cart-api",
  checkout: google + "/guides/overview/native-checkout",
  reporting: google + "/guides/merchant-center/analytics",
  eligibility: google + "/guides/overview/merchant-center",
  shopper: "https://support.google.com/googlepay/answer/17085590?hl=en",
  shopify: "https://help.shopify.com/en/manual/online-sales-channels/agentic-storefronts/google",
  source: "https://developers.cloudflare.com/api/radar/agent-readiness/methods/summary/",
  sample: "https://blog.cloudflare.com/agent-readiness/",
  protocol: "https://ucp.dev/documentation/core-concepts/",
};
export const delta = (n: number) => (n > 0 ? "+" : "") + n.toFixed(2).replace("-", "−");
export const day = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
