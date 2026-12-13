import { cache } from "react";
import { fetchFeed } from "./feed-fetch";
import { completeDays, completeWeeks, utcCutoff, x402DailyExecution } from "./complete-days";
import audit from "./tempo-zero-days.json";

// Use the published snapshot, not another page's cached copy of the feed.
const origin = "https://dashboard.agenteconomy.to";
async function read(file: string) {
  const response = await fetchFeed(origin + "/" + file);
  if (!response.ok) throw new Error(file + " responded " + response.status);
  return response.json();
}

export const getActivityWeb = cache(() => read("web-sources.json").catch(() => null));

type TempoRow = { day: string; events: number; payers: number; payees: number };
type Scan = { chain: number; contract: string; firstBlock: string; headBlock: string; headTs: number; from: string; through: string; logs: number };
type Tempo = { updatedAt?: string; daily?: TempoRow[]; totalEvents?: number; coverage?: Scan };
const shift = (date: string, days: number) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);

// data.json only carries active days. Only insert a zero with an audited
// manifest or a matching, complete range scan from the same Tempo publication.
export function tempoPeriods(series: Tempo, feed: Tempo | null, now = new Date()) {
  const missing = { asOf: null, daily: [] as TempoRow[] };
  const time = feed?.updatedAt;
  const cutoff = utcCutoff(time, now);
  if (!time || !cutoff || !feed?.daily?.length || !series.daily?.length ||
      feed.totalEvents !== series.totalEvents || !Number.isSafeInteger(feed.totalEvents) ||
      JSON.stringify(feed.daily.slice(-90)) !== JSON.stringify(series.daily)) return missing;
  const zeroDays = new Set(Object.keys(audit.zeroDayManifests));
  const scan = feed.coverage;
  let end = cutoff;
  if (scan) {
    if (scan.chain !== 4217 || scan.contract !== audit.contract || scan.firstBlock !== "9764000" ||
        !Number.isSafeInteger(+scan.headBlock) || +scan.headBlock <= +scan.firstBlock ||
        !Number.isSafeInteger(scan.headTs) || scan.headTs <= 0 || scan.headTs > Date.parse(time) / 1000 + 60 ||
        scan.logs !== feed.totalEvents || scan.logs <= 0 ||
        (series.coverage && JSON.stringify(series.coverage) !== JSON.stringify(scan))) return missing;
    const head = new Date(scan.headTs * 1000).toISOString().slice(0, 10);
    if (scan.from !== shift(head, -35) || scan.through !== shift(head, -1) ||
        !feed.daily.every((r, i, rows) => Number.isSafeInteger(r.events) && r.events > 0 &&
          r.day <= head && (!i || rows[i - 1].day < r.day)) ||
        feed.daily.reduce((sum, r) => sum + r.events, 0) !== scan.logs) return missing;
    end = head < end ? head : end;
    for (let day = scan.from; day <= scan.through; day = shift(day, 1)) zeroDays.add(day);
  }
  const rows = new Map(completeDays(series.daily, end, now).map(r => [r.day, r]));
  for (const day of zeroDays) {
    if (day >= series.daily[0].day && day < end && !rows.has(day)) {
      rows.set(day, { day, events: 0, payers: 0, payees: 0 });
    }
  }
  return { asOf: time, daily: [...rows.values()].sort((a, b) => a.day.localeCompare(b.day)) };
}

// Preserve snapshot totals. Only the time series are limited to closed UTC
// periods, using each query's own timestamp. Never mutate the raw API payload.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function completedActivity(data: any, tempo: Tempo | null, now = new Date()) {
  if (!data || typeof data !== "object") throw new Error("Missing activity snapshot");
  const out = { ...data };
  const counted = (field: string) => (r: Record<string, unknown>) => {
    const value = r[field];
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
  };
  const at = (key: string) => data.meta?.queries?.[key]?.executedAt ?? data[key]?.asOf;
  if (data.x402) {
    const time = x402DailyExecution(data);
    out.x402 = {
      ...data.x402,
      daily: completeDays(data.x402.daily, time, now).filter(counted("txs")),
      recentFacilitators: completeDays(data.x402.recentFacilitators, time, now),
    };
  }
  if (data.olas) out.olas = { ...data.olas, weekly: completeWeeks(data.olas.weekly, at("olas"), now).filter(counted("txs")) };
  for (const [key, field] of Object.entries({ erc8004Registry: "agents", baseAgentic: "total", virtualsAcp: "memos" })) {
    if (data[key]) out[key] = { ...data[key], daily: completeDays(data[key].daily, at(key), now).filter(counted(field)) };
  }
  if (data.tempoMpp) out.tempoMpp = { ...data.tempoMpp, ...tempoPeriods(data.tempoMpp, tempo, now) };
  return out;
}

export const getActivityFeed = cache(async () => {
  const [data, tempo] = await Promise.all([read("data.json"), read("tempo-data.json").catch(() => null)]);
  return completedActivity(data, tempo);
});
