import type { ReportEdition } from "./report-catalog";

type Metric = ReportEdition["metrics"][number];
type Comparable = Metric & { comparison: NonNullable<Metric["comparison"]>; momPct: number };
type Disclosure = {
  id: string; company: string; date: string; period: string; url: string;
  type: string; value: string; label: string; fact: string; limit: string;
};

function monthOffset(month: string, offset: number) {
  const d = new Date(month + "-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + offset);
  return d.toISOString().slice(0, 7);
}

// Only use reconciled, full-month observations with a comparable prior month.
// A missing day is not a zero, and the two counts never form a ratio.
function comparable(m: Metric, month: string): m is Comparable {
  const c = m.comparison;
  if (!c || !m.comparisonKey || c.comparisonKey !== m.comparisonKey ||
      c.month !== monthOffset(month, -1) || !(c.value > 0) || m.unit !== "count" ||
      !Number.isSafeInteger(m.value) || m.value < 0 || !Number.isFinite(m.momPct) ||
      m.momPct !== Math.round((m.value / c.value - 1) * 1000) / 10 ||
      m.start !== month + "-01" || m.end !== monthOffset(month, 1) + "-01" ||
      m.grain === "week") return false;
  const count = m.grain === "month" ? 1 : (Date.parse(m.end) - Date.parse(m.start)) / 86400000;
  const dates = new Set(m.rows.map(r => r.date));
  return m.rows.length === count && dates.size === count &&
    m.rows.every((r, i) => dates.has(`${month}-${String(i+1).padStart(2, "0")}`) && Number.isSafeInteger(r.value) && r.value >= 0) &&
    m.rows.reduce((sum, r) => sum + r.value, 0) === m.value;
}

function movement(m: Comparable) {
  if (m.momPct === 0) return "held steady";
  if (m.value > 2 * m.comparison.value) return "more than doubled";
  if (m.value === 2 * m.comparison.value) return "doubled";
  if (m.value < m.comparison.value / 2) return "fell by more than half";
  return m.momPct > 0 ? "rose" : "fell";
}

export function monthlyInsight({ month, metrics }: ReportEdition) {
  const tx = metrics.find(m => m.id === "x402Txs");
  const reg = metrics.find(m => m.id === "ercRegistrations");
  if (!tx || !reg || !comparable(tx, month) || !comparable(reg, month)) return null;
  const a = movement(tx), b = movement(reg);
  const join = Math.sign(tx.momPct) !== Math.sign(reg.momPct) ? "while" : "and";
  const statement = a === b
    ? `Both x402 transactions and new ERC-8004 registrations ${a}.`
    : `x402 transactions ${a} ${join} new ERC-8004 registrations ${b}.`;
  return { tx, reg, statement, join };
}

// Draft only. Input is the editorially reviewed commerce library, never the
// raw discovery queue. Compare evidence types, not unlike units or growth rates.
const priority = new Map([["Orders", 3], ["Payments", 3], ["Adoption", 2], ["Traffic", 1]]);
export function shortlist(edition: ReportEdition, library: Disclosure[]) {
  const period = new Date(edition.month + "-01T00:00:00Z")
    .toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  return library.filter(d =>
    d.date.slice(0, 7) === edition.month && d.date <= edition.publishedAt.slice(0, 10) &&
    d.period === period && priority.has(d.type) && /\d/.test(d.value) &&
    d.url.startsWith("https://") && d.fact.trim() && d.limit.trim() &&
    !/\b(x402|erc[ -]?8004)\b/i.test([d.company, d.label, d.fact].join(" "))
  ).sort((a, b) => priority.get(b.type)! - priority.get(a.type)! || a.id.localeCompare(b.id));
}

// The website supplies a frozen selection. The review job may supply an
// unapproved candidate or leave the third column out entirely.
type Spotlight = { date: string; label: string; value: string; scope: string; context: string };
const fmt = (n: number) => n.toLocaleString("en-US");

export function cardFeature(edition: ReportEdition, source?: Spotlight) {
  const insight = monthlyInsight(edition);
  if (!insight) return null;
  const { tx, reg, statement, join } = insight;
  const date = (iso: string, day = false) => new Date(iso).toLocaleDateString("en-US",
    { month: "short", day: day ? "numeric" : undefined, timeZone: "UTC" });
  const prior = date(tx.comparison.month + "-01");
  const previousMonth = new Date(tx.comparison.month + "-01").toLocaleDateString("en-US", {month:"long", timeZone:"UTC"});
  const asOf = source ? date(source.date, true) : "";
  const delta = (pct: number) => `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct).toFixed(1)}%`;
  const txs = tx.value >= 1e6 ? (tx.value / 1e6).toFixed(2) + "M" : fmt(tx.value);
  const registrations = fmt(reg.value);
  const metrics = [
    { label: "Tracked x402 transactions", value: txs, change: delta(tx.momPct), detail: `vs ${prior}` },
    { label: "New ERC-8004 registrations", value: registrations, change: delta(reg.momPct), detail: `vs ${prior}` },
  ];
  if (source) metrics.push({ label:source.label, value:source.value, change:"", detail:[source.scope, asOf].filter(Boolean).join(" · ") });
  const move = (pct: number) => pct === 0 ? "held steady at" :
    `${pct > 0 ? "rose" : "fell"} ${Math.abs(pct).toFixed(1)}% to`;
  const facts = `Compared with ${previousMonth}, tracked x402 transactions ${move(tx.momPct)} ${txs} ${join} new ERC-8004 registrations ${move(reg.momPct)} ${registrations}.`;
  const context = source?.context ?? "";
  return { statement, metrics, facts, context, asOf };
}
