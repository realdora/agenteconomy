import type { ReportEdition } from "./report-catalog";
import { monthName } from "./report-data";
import { fmt, usd } from "./stats-data";
import { cardFeature } from "./report-insight";
import spotlights from "../content/report-spotlights.json";

const picks = [
  ["x402Txs", "Tracked x402 transactions"],
  ["x402Volume", "x402 gross transfer volume"],
  ["ercRegistrations", "New ERC-8004 registrations"],
  ["acpMemos", "Legacy ACP memos"],
  ["baseTransactions", "Base agentic transactions"],
  ["tempoEvents", "Tempo channel events"],
  ["olasTransactions", "Olas · full weeks starting in month"],
] as const;

// The monthly review tool proposes stories. Only a pinned editorial selection
// can change the card, independent of later edits to the commerce library.
function shareFeature(edition: ReportEdition) {
  const key = `${edition.month}:${edition.revision}`;
  const source = Object.entries(spotlights).find(([id]) => id === key)?.[1];
  if (!source || source.sourceCommit !== edition.source.commit) return null;
  const card = cardFeature(edition, source);
  return card && { ...card, source };
}

// Copy, preview and download must describe the very same frozen edition.
export function shareDetails(edition: ReportEdition) {
  const { month, revision, metrics } = edition;
  const name = monthName(month);
  const title = `State of the Agent Economy — ${name}`;
  const feature = shareFeature(edition);
  const highlights = feature?.metrics ?? picks.flatMap(([id, label]) => {
    const m = metrics.find(m => m.id === id);
    return m ? [{ label, value: (m.unit === "USD" ? usd : fmt)(m.value) }] : [];
  }).slice(0, 3);
  const summary = highlights.map(h => `${h.label}: ${h.value}`).join(" · ");
  const text = feature ? `${title}\n${feature.facts} ${feature.context}` : summary ? `${title}\n${summary}` : title;
  const image = `/reports/${month}/share/${revision}.png`;
  return { month, name, revision, title, highlights, feature, text, image, alt: text,
    url: `https://agenteconomy.to/reports/${month}` };
}

export type ShareDetails = ReturnType<typeof shareDetails>;
