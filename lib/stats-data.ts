// Shared data plumbing for the /stats answer pages. If a feed is down this
// throws: ISR then keeps serving the last good page, and a deploy stops instead
// of publishing gaps, 404s or an old snapshot.

import type { WebSourcesData } from "./web-sources";
import { activityIndex } from "./activity";
import { getActivityFeed, getActivityWeb } from "./activity-feed";
import { getCoverage, type CoverageSummary } from "./coverage-feed";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type RawAgentData = any;

export type StatsContext = {
  data: RawAgentData;
  web: WebSourcesData;
  index: ReturnType<typeof activityIndex>;
  coverage: CoverageSummary;
};

export async function getStatsContext(): Promise<StatsContext> {
  const [data, web, coverage] = await Promise.all([
    getActivityFeed(),
    getActivityWeb(),
    getCoverage(),
  ]);
  if (!web) throw new Error("web-sources.json is unavailable");
  return { data, web, coverage, index: activityIndex(data, web) };
}

export const fmt = (v: unknown): string => {
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString("en-US") : "—";
};

export const usd = (v: unknown): string => {
  const n = Number(v);
  return Number.isFinite(n) ? `$${n.toLocaleString("en-US")}` : "—";
};

export function asOfLabel(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}
