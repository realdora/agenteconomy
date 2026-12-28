// Live per-protocol headline stats pulled from data.json with hourly ISR.
// Rendered server-side as a plain-text stats table on each protocol page so the
// CURRENT figures — with an explicit "as of" stamp — are in the HTML for search
// and AI crawlers. This replaces the old pattern of hardcoding figures in the
// long-form prose, which froze June numbers into pages that looked current.

import { acpNote, erc8004Note, X402_POLYGON_NOTE } from "./coverage-notes";
import { getCoverage, type CoverageSummary } from "./coverage-feed";
import { getActivityFeed, getActivityWeb } from "./activity-feed";

import { facilitatorShares } from "./activity";
import { completeWeeks } from "./complete-days";

export type StatRow = { label: string; value: string; note?: string };

export type ProtocolStats = {
  asOf: string | null; // ISO stamp of the section's own execution time
  // The one figure worth putting in the <title>. Search results for these pages
  // used to read "x402 | agent economy", which promises nothing a SERP snippet
  // doesn't already show — and measured out at 0.2–0.4% CTR against 9% on the
  // question-titled stat pages. The live count is the thing only this site has.
  headline: { value: string; noun: string };
  rows: StatRow[];
  faq: { q: string; a: string }[];
  // Dated scope/concentration caveat shown under the table (lib/coverage-notes.ts).
  coverageNote?: string;
  isLive: boolean;
};

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const fmt = (v: unknown): string => num(v).toLocaleString("en-US");
const usd = (v: unknown): string => `$${num(v).toLocaleString("en-US")}`;

export function formatAsOf(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

type Row = Record<string, unknown>;
const arr = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : []);
const last = (v: unknown): Row => arr(v).at(-1) ?? {};
const first = (v: unknown): Row => arr(v)[0] ?? {};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function buildStats(slug: string, d: any, c: CoverageSummary | null): ProtocolStats | null {
  switch (slug) {
    case "x402": {
      const x = d.x402 ?? {};
      const daily = last(x.daily);
      const topChain = first(x.chains);
      const { first: topFac } = facilitatorShares(x.protocols);
      const asOfLabel = formatAsOf(x.asOf ?? d.updatedAt) ?? "the latest pipeline run";
      return {
        asOf: x.asOf ?? d.updatedAt ?? null,
        headline: { value: fmt(x.totalTxs), noun: "tracked transactions" },
        rows: [
          { label: "Cumulative transactions", value: fmt(x.totalTxs),
            ...(x.payaiSolanaCoverage?.queries?.x402Cumulative?.status === "excluded"
              ? { note: "Excludes the PayAI Solana fee payer listed on Dec 28, 2026" } : {}) },
          { label: "Gross transfer volume (USD)", value: usd(x.totalVolume) },
          { label: "Latest daily transactions", value: Number.isFinite(daily.txs) ? fmt(daily.txs) : "—", note: String(daily.day ?? "") },
          { label: "Facilitators tracked", value: fmt(x.facilitatorsTracked) },
          { label: "Chains tracked", value: fmt(x.chainsTracked) },
          { label: "Most facilitator address activity", value: String(topChain.name ?? "—"), note: `${fmt(topChain.txs)} records · separate scope` },
          { label: "Largest named facilitator", value: topFac?.name ?? "—", note: topFac ? `${topFac.share}% of cumulative transactions` : undefined },
        ],
        faq: [
          {
            q: "How many x402 transactions have been processed?",
            a: `As of ${asOfLabel}, agent economy tracks ${fmt(x.totalTxs)} cumulative x402 transactions and ${usd(x.totalVolume)} in gross transfers across ${fmt(x.chainsTracked)} chains. We count EVM transactions and Solana transfers through tracked facilitators. One buyer may pay multiple times.`,
          },
          {
            q: "Which chain has the most activity at tracked facilitator addresses?",
            a: `${String(topChain.name ?? "The top chain")} has ${fmt(topChain.txs)} address activity records. This broader count can include transfers outside x402.${topFac ? ` ${topFac.name} leads named facilitators with ${topFac.share}% of cumulative transactions. Other combines multiple sources.` : ""}`,
          },
        ],
        coverageNote: X402_POLYGON_NOTE,
        isLive: true,
      };
    }
    case "erc-8004": {
      const r = d.erc8004Registry ?? {};
      const daily = last(r.daily);
      const topChain = first(r.chains);
      const asOfLabel = formatAsOf(r.asOf ?? d.updatedAt) ?? "the latest pipeline run";
      return {
        asOf: r.asOf ?? d.updatedAt ?? null,
        headline: { value: fmt(r.totalAgents), noun: "registration events" },
        rows: [
          { label: "Registration events", value: fmt(r.totalAgents) },
          { label: "Chains tracked", value: fmt(r.chainsTracked) },
          { label: "Largest chain", value: String(topChain.name ?? "—"), note: `${fmt(topChain.agents)} registrations` },
          { label: "Latest complete day · registrations", value: Number.isFinite(daily.agents) ? fmt(daily.agents) : "—", note: String(daily.day ?? "") },
          ...(c?.erc
            ? [
                { label: "Card-host scan · last 7 days", value: fmt(c.erc.last7.total), note: `${c.erc.last7.from} to ${c.erc.last7.to}` },
                { label: "— from the largest single source", value: `${Math.round(c.erc.last7.largestShare * 1000) / 10}%`, note: c.erc.last7.largestSource },
                { label: "— excluding that source", value: fmt(c.erc.last7.exLargest) },
                { label: `Card-host records since ${c.erc.allTime.from}`, value: fmt(c.erc.allTime.total), note: [`through ${c.erc.allTime.to}`, c.erc.historyNote].filter(Boolean).join(" · ") },
                { label: "— leading host in daily top-five lists", value: `${Math.round(c.erc.allTime.largestShare * 1000) / 10}%`, note: c.erc.allTime.largestSource },
                { label: "— excluding those listed records", value: fmt(c.erc.allTime.exLargest) },
              ]
            : []),
        ],
        faq: [
          {
            q: "How many ERC-8004 agents are registered?",
            a: `As of ${asOfLabel}, ERC-8004 registries logged ${fmt(r.totalAgents)} registration events across ${fmt(r.chainsTracked)} chains, counted from on-chain Registered events (testnets excluded). This is a count of registrations, not of distinct operators or active agents.`,
          },
        ],
        coverageNote: erc8004Note(c),
        isLive: true,
      };
    }
    case "virtuals-acp": {
      const v = d.virtualsAcp ?? {};
      const jobs = c?.acp?.last7;
      const daily = last(v.daily);
      const asOfLabel = formatAsOf(v.asOf ?? d.updatedAt) ?? "the latest pipeline run";
      return {
        asOf: v.asOf ?? d.updatedAt ?? null,
        headline: jobs
          ? { value: fmt(jobs.completed), noun: "V2 completions in 7 days" }
          : { value: fmt(v.totalMemos), noun: "legacy Base memos" },
        rows: [
          { label: "ACP V2 · completed jobs", value: jobs ? fmt(jobs.completed) : "Unavailable", note: jobs ? `${jobs.from} to ${jobs.to} · EVM only` : "No verified window" },
          ...(jobs ? [{ label: "ACP V2 · jobs created", value: fmt(jobs.created), note: "Same seven days · EVM only" }] : []),
          { label: "Legacy Base · cumulative memos", value: fmt(v.totalMemos), note: "Multiple memos can describe one job" },
          { label: "Last recorded daily memos", value: Number.isFinite(daily.memos) ? fmt(daily.memos) : "—", note: String(daily.day ?? "") },
          { label: "Unique senders on that day", value: Number.isFinite(daily.senders) ? fmt(daily.senders) : "—", note: String(daily.day ?? "") },
        ],
        faq: [{
          q: "How many jobs did Virtuals ACP complete?",
          a: `${jobs ? `From ${jobs.from} to ${jobs.to}, ACP V2 recorded ${fmt(jobs.completed)} job completions on the EVM chains we track. Solana is outside this count.` : "Current ACP V2 completions are unavailable."} Separately, the legacy Base contracts recorded ${fmt(v.totalMemos)} memos as of ${asOfLabel}. A single job can generate several memos.`,
        }],
        coverageNote: acpNote(c),
        isLive: true,
      };
    }
    case "olas": {
      const o = d.olas ?? {};
      const weekly = last(o.weekly);
      const topChain = first(o.chains);
      const chainCount = arr(o.chains).length;
      const share = num(o.totalTxs) > 0 ? Math.round((num(topChain.txs) / num(o.totalTxs)) * 1000) / 10 : 0;
      const asOfLabel = formatAsOf(o.asOf ?? d.updatedAt) ?? "the latest pipeline run";
      return {
        asOf: o.asOf ?? d.updatedAt ?? null,
        headline: { value: fmt(o.totalTxs), noun: "agent transactions" },
        rows: [
          { label: "Cumulative transactions", value: fmt(o.totalTxs) },
          { label: "Chains tracked", value: fmt(chainCount) },
          { label: "Largest chain", value: String(topChain.name ?? "—"), note: `${fmt(topChain.txs)} txs · ${share}%` },
          { label: "Latest complete week", value: Number.isFinite(weekly.txs) ? fmt(weekly.txs) : "—", note: weekly.week ? `week of ${weekly.week}` : undefined },
        ],
        faq: [
          {
            q: "How many Olas transactions have there been?",
            a: `As of ${asOfLabel}, agent economy tracks ${fmt(o.totalTxs)} cumulative Olas agent transactions across ${fmt(chainCount)} chains. ${String(topChain.name ?? "Gnosis")} is the largest chain with ${fmt(topChain.txs)} transactions (${share}% of the tracked total).`,
          },
        ],
        isLive: true,
      };
    }
    case "tempo-mpp": {
      const t = d.tempoMpp ?? {};
      const daily = last(t.daily);
      const asOfLabel = formatAsOf(t.asOf ?? d.updatedAt) ?? "the latest pipeline run";
      return {
        asOf: t.asOf ?? d.updatedAt ?? null,
        headline: { value: fmt(t.totalEvents), noun: "channel events" },
        rows: [
          { label: "Total MPP events", value: fmt(t.totalEvents) },
          { label: "Unique payers", value: fmt(t.uniquePayers) },
          { label: "Unique payees", value: fmt(t.uniquePayees) },
          { label: "Latest daily events", value: Number.isFinite(daily.events) ? fmt(daily.events) : "—", note: String(daily.day ?? "") },
        ],
        faq: [
          {
            q: "How much Tempo MPP activity is there?",
            a: `As of ${asOfLabel}, agent economy has indexed ${fmt(t.totalEvents)} Tempo MPP events from ${fmt(t.uniquePayers)} unique payer addresses and ${fmt(t.uniquePayees)} unique payees, via a direct Tempo RPC indexer. ${Number.isFinite(daily.events) ? "Events include funding and settlement activity." : "Daily coverage is under review."}`,
          },
        ],
        isLive: true,
      };
    }
    case "masumi": {
      const m = (d.masumi ?? {}) as Record<string, unknown>;
      const total = num(m.totalTxs);
      if (!total) return null;
      const weekly = completeWeeks(arr(m.weekly), m.asOf);
      const lastWeek = weekly.at(-1) ?? {};
      const asOfLabel = formatAsOf((m.asOf as string) ?? (d.updatedAt as string)) ?? "the latest refresh";
      return {
        asOf: (m.asOf as string) ?? (d.updatedAt as string) ?? null,
        headline: { value: fmt(total), noun: "escrow payments" },
        rows: [
          { label: "Escrow transactions", value: fmt(total), note: "mainnet payment contract" },
          { label: "Chain", value: "Cardano", note: "the only non-EVM rail tracked" },
          ...(weekly.length
            ? [
                { label: `Latest complete week`, value: fmt(lastWeek.txs), note: String(lastWeek.week ?? "") },
                { label: "Weeks of history", value: fmt(weekly.length), note: "rebuilt from full contract history" },
              ]
            : []),
          { label: "Source", value: "Koios public API", note: "cross-verified against Masumi's explorer" },
        ],
        faq: [
          {
            q: "How many Masumi transactions are there?",
            a: `As of ${asOfLabel}, agent economy counts ${fmt(total)} transactions against the Masumi mainnet payment contract on Cardano, read from the chain through the public Koios API and cross-verified against Masumi's own explorer. The unit is escrow settlement activity, not audited end-user commerce.`,
          },
          {
            q: "Why is Masumi counted differently from the other protocols?",
            a: "It settles on Cardano rather than an EVM chain or Solana, so it cannot be read by the same Dune queries or RPC log scans. It is walked through Koios, a public Cardano API, and its figures live in web-sources.json with the other externally-sourced signals — a statement about provenance, not about confidence.",
          },
        ],
        isLive: true,
      };
    }
    default:
      return null;
  }
}

// No fallback figures here on purpose: stale numbers presented as live is the
// exact failure mode this module exists to remove. A failed read throws, so ISR
// keeps the last good page.
export async function getProtocolStats(slug: string): Promise<ProtocolStats | null> {
  const d = slug === "masumi" ? await getActivityWeb() : await getActivityFeed();
  if (!d) throw new Error("web-sources.json is unavailable");
  const c = slug === "erc-8004" || slug === "virtuals-acp" ? await getCoverage() : null;
  return buildStats(slug, d, c);
}
