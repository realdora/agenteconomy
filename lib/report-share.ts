import type { ReportEdition } from "./report-catalog";
import { monthName } from "./report-data";
import { fmt, usd } from "./stats-data";

const picks = [
  ["x402Txs", "Tracked x402 transactions"],
  ["x402Volume", "x402 settled volume"],
  ["ercRegistrations", "New ERC-8004 registrations"],
  ["acpMemos", "Legacy ACP memos"],
  ["baseTransactions", "Base agentic transactions"],
  ["tempoEvents", "Tempo channel events"],
  ["olasTransactions", "Olas · full weeks starting in month"],
] as const;

// Copy, preview and download must describe the very same frozen edition.
export function shareDetails(edition: ReportEdition) {
  const { month, revision, metrics } = edition;
  const name = monthName(month);
  const title = `State of the Agent Economy — ${name}`;
  const highlights = picks.flatMap(([id, label]) => {
    const m = metrics.find(m => m.id === id);
    return m ? [{ label, value: (m.unit === "USD" ? usd : fmt)(m.value) }] : [];
  }).slice(0, 3);
  const summary = highlights.map(h => `${h.label}: ${h.value}`).join(" · ");
  const text = summary ? `${title}\n${summary}` : title;
  const image = `/reports/${month}/share/${revision}.png`;
  return { month, name, revision, title, highlights, text, image, alt: `${text} · Edition ${revision}`,
    url: `https://agenteconomy.to/reports/${month}` };
}

export type ShareDetails = ReturnType<typeof shareDetails>;
