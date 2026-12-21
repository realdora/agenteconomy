// Headline figures for /data. A missing feed shows a dash, never an old number.
import { getActivityFeed, getActivityWeb } from "./activity-feed";
import { activityIndex } from "./activity";

export type AgentData = {
  updatedAt: string | null;
  totalEvents: number | null; // null if any series is unavailable
  grossVolumeUsd: number | null;
};

export async function getAgentData(): Promise<AgentData> {
  try {
    const [d, web] = await Promise.all([getActivityFeed(), getActivityWeb()]);
    return {
      updatedAt: typeof d.updatedAt === "string" ? d.updatedAt : null,
      totalEvents: activityIndex(d, web)?.total ?? null,
      grossVolumeUsd: Number.isFinite(d.x402?.totalVolume) ? d.x402.totalVolume : null,
    };
  } catch {
    return { updatedAt: null, totalEvents: null, grossVolumeUsd: null };
  }
}

// Compact display only. Do not append a lower-bound sign to a rounded figure.
export function formatEvents(n: number | null): string {
  if (n === null) return "—";
  if (n >= 1e9) return `${Math.round(n / 1e8) / 10}B`;
  if (n >= 1e6) return `${Math.round(n / 1e6)}M`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}K`;
  return `${n}`;
}
