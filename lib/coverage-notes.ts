// Scope and concentration notes for the tracked series, shown wherever the
// affected number is quoted (protocol page, answer page, monthly report).
//
// The figures in these notes come from the coverage-extensions feed
// (lib/coverage-feed.ts) and are computed at render time. The STATIC_* texts
// are the dated fallbacks used only when that feed is unreachable: they state
// what was checked and when, and carry no figure that could go stale silently.

import type { CoverageSummary, SourceWindow } from "./coverage-feed";

export const NOTES_REVIEWED = "November 11, 2026";

const fmt = (v: number): string => v.toLocaleString("en-US");
const pct = (share: number): string => `${Math.round(share * 1000) / 10}%`;
const longDay = (day: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const chainName = (c: string): string => ({ base: "Base", robinhood: "Robinhood Chain", arc: "Arc" })[c] ?? c;
const list = (items: string[]): string => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

const STATIC_ERC8004_NOTE =
  `Concentration: registering is cheap, and one integration can dominate the count. An agent economy scan of the agent-card URL in every Registered event found that a single domain (centralcity.ai) accounted for the large majority of registrations from mid-October 2026 onward, each under a different owner address. Read the October–November surge as one application onboarding accounts rather than broad-based adoption. Reviewed ${NOTES_REVIEWED}.`;

const STATIC_ACP_NOTE =
  `Scope: the memo series counts ACP's two legacy contracts on Base, where activity fell to near zero in early November 2026. Virtuals' current ACP contract is deployed on Base, Robinhood Chain, Arc and Solana; this site tracks its EVM deployments separately, in jobs, and does not cover Solana. Read the memo series as the wind-down of the legacy contracts, not as a measure of all ACP activity. Reviewed ${NOTES_REVIEWED}.`;

// Dated, hand-checked note. Figures are from agent economy's own Dune checks
// (evidence: data-pilot artifacts/polygon-drop-20261211); no cause is asserted.
export const X402_POLYGON_NOTE =
  "Scope note, reviewed December 12, 2026. The daily count fell by roughly half after December 7, 2026. One facilitator, listed here as Polygon, had been settling about 230,000 payments a day; its last on-chain settlement to its main payee was at 14:07 UTC on December 7, and it has recorded none since. In our November check, 99.9% of that facilitator's payments went to a single payee address (0x66fa4d79…2ec8) at a median of $0.01. We report what the chain shows and do not know why the activity stopped. Earlier totals still include it.";

const windowSentence = (w: SourceWindow, period: string): string =>
  `${period}, ${pct(w.largestShare)} of ${fmt(w.total)} registrations across all tracked chains carried agent-card URLs on a single domain (${w.largestSource}); excluding it leaves ${fmt(w.exLargest)}.`;

export function erc8004Note(c: CoverageSummary | null): string {
  const e = c?.erc;
  if (!e) return STATIC_ERC8004_NOTE;
  return `${windowSentence(e.last7, `In the seven days to ${longDay(e.last7.to)}`)} A shared card host can serve many operators. The registry alone supplies the headline count. ${e.historyNote ?? ""}`.trim();
}

export function acpNote(c: CoverageSummary | null): string {
  const a = c?.acp;
  if (!a) return STATIC_ACP_NOTE;
  return `Scope: the memo series counts ACP's two legacy contracts on Base, where activity fell to near zero in early November 2026. Virtuals' current ACP contract is tracked separately, in jobs: ${fmt(a.last7.created)} jobs were created on it in the seven days to ${longDay(a.last7.to)} (${fmt(a.last7.completed)} completed), on ${list(a.chains.map(chainName))}, and it has averaged about ${fmt(a.perDay)} a day since this series starts on ${longDay(a.since)}. That contract was already live before the legacy contracts went quiet, so the decline in memos is not simply activity moving to it. ACP on Solana is not covered. Jobs and memos are different units and are never added together.`;
}

// Notes attached to a monthly report at render time. The fixed editions in
// monthly-reports.json are never rewritten; these sit beside the numbers.
export function reportAnnotations(
  ym: string, c: CoverageSummary | null, frozenRegistrations: number | undefined, hasMemos: boolean
): string[] {
  if (ym < "2026-10") return [];
  const notes: string[] = [];
  const month = c?.erc?.month(ym);
  if (month && frozenRegistrations !== undefined && month.largestShare >= 0.5) {
    // The host breakdown is refreshed separately. Its denominator can differ
    // from the registration series preserved in the closed edition.
    const scope = month.total !== frozenRegistrations
      ? `The separate agent-card analysis covers ${fmt(month.total)} ERC-8004 registrations for this month. The frozen report records ${fmt(frozenRegistrations)}. `
      : `Of the ${fmt(month.total)} ERC-8004 registrations, `;
    const share = month.total !== frozenRegistrations
      ? `In the separate analysis, ${pct(month.largestShare)}`
      : pct(month.largestShare);
    notes.push(`${scope}${share} used agent-card URLs on ${month.largestSource}. This concentration limits what the change in registrations tells us about adoption.`);
  } else if (!month && ym === "2026-10" && frozenRegistrations !== undefined) {
    notes.push("One application with agent cards hosted on centralcity.ai accounted for most of the October surge in ERC-8004 registrations.");
  }
  if (hasMemos) notes.push("Virtuals ACP memos cover two legacy contracts on Base. The current contract records jobs separately, so a change in memos describes only the legacy contracts.");
  return notes;
}

// Use the feed’s query-specific assessment, never the number of signatures
// mentioning a signer. The catalog and stablecoin mix have separate sources.
const payaiQueryByStat: Readonly<Record<string, string>> = {
  "x402-transactions": "x402Cumulative",
  "average-x402-transaction-size": "x402Cumulative",
  "how-big-is-the-agent-economy": "x402Cumulative",
  "how-much-money-do-ai-agents-move": "x402Cumulative",
  "x402-vs-virtuals-acp": "x402Cumulative",
  "x402-vs-tempo-mpp": "x402Cumulative",
  "x402-daily-transactions": "x402Daily",
  "is-x402-growing": "x402Daily",
};

export function payaiNote(slug: string, coverage?: { queries?: Record<string, { status?: string }> }) {
  const query = payaiQueryByStat[slug];
  if (!query || !coverage) return null;
  const status = coverage.queries?.[query]?.status;
  if (status === "included") return null;
  return status === "excluded"
    ? "The x402 figures exclude a Solana address that PayAI lists as a fee payer. Some transfers may be missing."
    : "Coverage of PayAI transfers on Solana is under review.";
}
