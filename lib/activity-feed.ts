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

type TempoRow = { day: string; events: number; payers: number; payees: number; reserveEvents?: number; byType?: Record<string,number> };
type Scan = { chain: number; contract?: string; version?: string; emitters?: Record<string,number>; activeChannels7d?: number; firstBlock: string; headBlock: string; headTs: number; from: string; through: string; logs: number };
type Tempo = { updatedAt?: string; daily?: TempoRow[]; totalEvents?: number; coverage?: Scan; byType?: Record<string,number>; uniquePayers?: number; uniquePayees?: number };
const shift = (date: string, days: number) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);

// Fill quiet days only after the two publications agree on both emitters.
export function tempoPeriods(series: Tempo, feed: Tempo | null, now = new Date()) {
  const missing = { asOf: null, daily: [] as TempoRow[] };
  const time = feed?.updatedAt;
  const cutoff = utcCutoff(time, now);
  if (!time || !cutoff || !feed?.daily?.length || !series.daily?.length ||
      feed.totalEvents !== series.totalEvents || !Number.isSafeInteger(feed.totalEvents) ||
      JSON.stringify(feed.daily.slice(-90)) !== JSON.stringify(series.daily)) return missing;
  const scan = feed.coverage;
  // Old coverage certificates prove a scan of just one emitter. Never infer
  // a quiet day across both contracts from those certificates.
  if (!scan) return missing;
  const reserve = "0x4d50500000000000000000000000000000000000";
  const old = scan.emitters?.[audit.contract] ?? 0;
  const added = scan.emitters?.[reserve] ?? 0;
  if (scan.version !== "stream-and-reserve-v1" || scan.chain !== 4217 || scan.firstBlock !== "9764000" ||
      !Number.isSafeInteger(+scan.headBlock) || +scan.headBlock <= +scan.firstBlock ||
      !Number.isSafeInteger(scan.headTs) || scan.headTs <= 0 || scan.headTs > Date.parse(time) / 1000 + 60 ||
      scan.from !== "2026-03-18" || Object.keys(scan.emitters ?? {}).length !== 2 ||
      ![old,added].every(n => Number.isSafeInteger(n) && n > 0) ||
      old + added !== scan.logs || scan.logs !== feed.totalEvents ||
      series.uniquePayers !== feed.uniquePayers || series.uniquePayees !== feed.uniquePayees ||
      JSON.stringify(series.byType) !== JSON.stringify(feed.byType) ||
      JSON.stringify(series.coverage) !== JSON.stringify(scan)) return missing;
  const head = new Date(scan.headTs * 1000).toISOString().slice(0, 10);
  if (scan.through !== shift(head, -1) || scan.through < scan.from) return missing;
  const events = new Map<string,TempoRow>();
  const types = new Map<string,number>();
  let total = 0, reserveTotal = 0, last = "";
  for (const r of feed.daily) {
    if (!r || !/^\d{4}-\d\d-\d\d$/.test(r.day) || !Number.isFinite(Date.parse(r.day)) ||
        shift(r.day,0) !== r.day || r.day <= last || r.day < shift(scan.from,-1) || r.day > head ||
        !Number.isSafeInteger(r.events) || r.events <= 0 || r.reserveEvents == null ||
        !Number.isSafeInteger(r.reserveEvents) || r.reserveEvents < 0 || r.reserveEvents > r.events) return missing;
    let n = 0;
    for (const [type,value] of Object.entries(r.byType ?? {})) {
      if (!Number.isSafeInteger(value) || value <= 0) return missing;
      n += value;
      types.set(type,(types.get(type) ?? 0)+value);
    }
    if (n !== r.events) return missing;
    last = r.day;
    events.set(r.day, r);
    total += n;
    reserveTotal += r.reserveEvents;
  }
  if (total !== scan.logs || reserveTotal !== added || types.size !== Object.keys(feed.byType ?? {}).length ||
      [...types].some(([k,n]) => feed.byType?.[k] !== n)) return missing;
  // Use the full feed. Its first and head days may be partial, and its last
  // 90 active records need not span 90 calendar days.
  const daily: TempoRow[] = [];
  for (let day=scan.from; day<head && day<cutoff; day=shift(day,1))
    daily.push(events.get(day) ?? {day,events:0,reserveEvents:0,payers:0,payees:0,byType:{}});
  return { asOf: time, daily };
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
