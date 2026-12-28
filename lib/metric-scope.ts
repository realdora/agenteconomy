import { completedActivity } from "./activity-feed";
import type { CoverageSummary } from "./coverage-feed";

export const meanings: Record<string, { unit: string; scope: string; limit: string }> = {
  x402: {
    unit: "EVM transactions and Solana transfers",
    scope: "Tracked x402 facilitator addresses across supported chains. The chains breakdown uses broader address activity and cannot be summed to totalTxs.",
    limit: "Includes repeat calls and possible tests. Gross transfer volume cannot establish retail sales or distinct buyers.",
  },
  "erc-8004": {
    unit: "registration events",
    scope: "ERC-8004 Registered events on tracked mainnets. totalAgents is the historical field name. The chains breakdown may omit networks.",
    limit: "The same operator can register many identities. Registrations alone give no active-user count.",
  },
  "virtuals-acp": {
    unit: "legacy Base memos",
    scope: "NewMemo events from the legacy Base contracts. ACP V2 job completions are reported separately.",
    limit: "One job can produce several memos. Never add these to job completions.",
  },
  "tempo-mpp": {
    unit: "channel events",
    scope: "Tracked Tempo MPP payment-channel events.",
    limit: "A channel can support many requests. The event count cannot establish the number of purchases.",
  },
  olas: {
    unit: "transactions",
    scope: "Tracked Olas activity across supported chains.",
    limit: "An address can submit multiple transactions.",
  },
};

// Keep historical API fields and unfiltered downloads intact. Carry the
// publication, protocol observation and latest completed period separately.
export function describeMetrics(
  raw: Parameters<typeof completedActivity>[0], tempo: Parameters<typeof completedActivity>[1],
  acp: CoverageSummary["acp"], now = new Date(),
) {
  const clean = completedActivity(raw, tempo, now);
  return (slug: string, key: string, field: string) => {
    const source = clean[key];
    const record = slug === "olas" ? source?.weekly?.at(-1) : source?.daily?.at(-1);
    const counter = ({ "virtuals-acp": "memos", "erc-8004": "agents", "tempo-mpp": "events" } as Record<string, string>)[slug] ?? "txs";
    const value = source?.[field];
    return {
      ...meanings[slug],
      ...(slug === "tempo-mpp" ? { scope: record
        ? "Channel lifecycle events on TempoStreamChannel and TIP20ChannelReserve, including top-ups."
        : "Last indexed channel total. Daily dual-contract coverage is unverified." } : {}),
      ...(slug === "x402" && source?.payaiSolanaCoverage ? { payaiSolanaCoverage: source.payaiSolanaCoverage } : {}),
      source: "https://agenteconomy.to/data.json",
      field: key + "." + field,
      asOf: source?.asOf ?? null,
      status: Number.isFinite(value) ? "observed" : "unavailable",
      latestCompleteObservation: record && Number.isFinite(record[counter]) ? {
        period: slug === "olas" ? "week starting" : "day",
        date: record.week ?? record.day, value: record[counter],
      } : null,
      ...(slug === "virtuals-acp" ? { acpV2: {
        source: "https://agenteconomy.to/coverage-extensions.json",
        unit: "jobs", coverage: "Tracked EVM chains only. Solana excluded.",
        status: acp ? "observed" : "unavailable", last7: acp?.last7 ?? null,
      } } : {}),
    };
  };
}
