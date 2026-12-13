// When a snapshot ages, a partial bucket in it remains partial forever.
export function utcCutoff(executedAt: unknown, now = new Date()): string | null {
  const time = typeof executedAt === "string" ? Date.parse(executedAt) : NaN;
  if (!Number.isFinite(time)) return null;
  return new Date(Math.min(time, now.getTime())).toISOString().slice(0, 10);
}

function validDay(day: unknown): day is string {
  return typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
}

export function completeDays<T extends { day?: unknown }>(
  rows: T[], executedAt: unknown, now = new Date(),
): T[] {
  const cutoff = utcCutoff(executedAt, now);
  if (!cutoff || !Array.isArray(rows)) return [];
  return rows.filter(r => validDay(r?.day) && r.day < cutoff)
    .sort((a, b) => String(a.day).localeCompare(String(b.day)));
}

export function completeWeeks<T extends { week?: unknown }>(
  rows: T[], executedAt: unknown, now = new Date(),
): T[] {
  const cutoff = utcCutoff(executedAt, now);
  if (!cutoff || !Array.isArray(rows)) return [];
  const lastStart = Date.parse(cutoff) - 7 * 86400000;
  return rows.filter(r => validDay(r?.week) && Date.parse(r.week) <= lastStart)
    .sort((a, b) => String(a.week).localeCompare(String(b.week)));
}

export function x402DailyExecution(data: { meta?: { queries?: { x402Daily?: { executedAt?: unknown } } }; x402?: { asOf?: unknown } } | null | undefined): unknown {
  return data?.meta?.queries?.x402Daily?.executedAt ?? data?.x402?.asOf;
}
