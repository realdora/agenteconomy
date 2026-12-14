import { z } from "zod";
import { fetchFeed } from "./feed-fetch";

const day = z.string().date();
const text = z.string().trim().min(1);
const record = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/), company: text, date: day, type: text,
  value: z.string(), label: text, period: text, title: text, fact: text, limit: text,
  url: text.url().refine(url => url.startsWith("https://")),
});
const library = z.array(record).min(1).refine(rows =>
  new Set(rows.map(r => r.id)).size === rows.length);
const scan = z.object({
  meta: z.object({ date: day }),
  rows: z.array(z.object({ check: text, value: z.number().int().nonnegative() })).min(1),
}).refine(({rows}) => new Set(rows.map(r => r.check)).size === rows.length);

export async function getDisclosures() {
  try {
    const response = await fetchFeed("https://dashboard.agenteconomy.to/commerce-disclosures.json");
    if (!response.ok) return null;
    const records = library.parse(await response.json());
    return records.sort((a,b) => b.date.localeCompare(a.date));
  } catch {
    return null;
  }
}

// A scan's observation date can precede both the section and feed timestamps.
export function commerceScan(raw: unknown) {
  const parsed = scan.safeParse(raw);
  if (!parsed.success) return null;
  const {meta, rows} = parsed.data;
  const keys = ["ucp", "acp", "ap2", "mpp", "x402"];
  const checks = keys.flatMap(key => {
    const row = rows.find(r => r.check === key);
    return row ? [{ name: key === "x402" ? key : key.toUpperCase(), value: row.value }] : [];
  });
  return checks.length ? { date: meta.date, checks } : null;
}

export const RESEARCH_UPDATED = "2026-12-14";
export function commerceModified(scanDate?: string, published?: string) {
  return [RESEARCH_UPDATED, scanDate || "", published || ""].sort().at(-1)!;
}
