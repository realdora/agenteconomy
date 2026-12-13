// Canonical index definition. Base can overlap other series. Never substitute
// a missing component or mix a fallback snapshot with a live total.
type Principal = {
  x402?: { totalTxs?: number };
  olas?: { totalTxs?: number };
  virtualsAcp?: { totalMemos?: number };
  erc8004Registry?: { totalAgents?: number };
  baseAgentic?: { totalTxs?: number };
  tempoMpp?: { totalEvents?: number };
};
export function activityIndex(data?: Principal | null, web?: { masumi?: { totalTxs?: number } } | null) {
  const sources: [string, unknown][] = [
    ["x402 transactions", data?.x402?.totalTxs],
    ["Olas agent transactions", data?.olas?.totalTxs],
    ["Virtuals ACP legacy memos", data?.virtualsAcp?.totalMemos],
    ["ERC-8004 registrations", data?.erc8004Registry?.totalAgents],
    ["Base agentic transactions", data?.baseAgentic?.totalTxs],
    ["Tempo MPP events", data?.tempoMpp?.totalEvents],
    ["Masumi escrow transactions", web?.masumi?.totalTxs],
  ];
  const parts: { label: string; value: number }[] = [];
  let total = 0;
  for (const [label, value] of sources) {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) return null;
    parts.push({ label, value });
    total += value;
  }
  return Number.isSafeInteger(total) ? { parts, total } : null;
}

export function isNamedFacilitator(name: unknown): name is string {
  return typeof name === "string" && name.trim() !== "" && !/^(?:others?|unknown|unattributed|unclassified)$/i.test(name.trim());
}

export function facilitatorShares(rows: unknown) {
  const groups: { name: string; share: number }[] = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    if (typeof r?.name !== "string" || !r.name.trim() || !Number.isFinite(r.share) || r.share < 0 || r.share > 100) continue;
    groups.push({ name: r.name.trim(), share: r.share });
  }
  const named = groups.filter(r => isNamedFacilitator(r.name)).sort((a, b) => b.share - a.share);
  const [first, second] = named;
  const topTwo = second ? Math.round((first.share + second.share) * 10) / 10 : null;
  return { groups, named, first, second, topTwo };
}

// Same rounding contract as the dashboard's displayTokenShare. With older
// feeds the displayed endpoints cannot prove that the share is exactly 0 or 100.
export function tokenShareLabel(split?: { usdcSharePct?: unknown; usdcVol?: number; totalVol?: number } | null) {
  const n = split?.usdcSharePct;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 100) return null;
  if (n === 100 || n === 0) {
    const { usdcVol, totalVol } = split ?? {};
    const verified = typeof totalVol === "number" && Number.isFinite(totalVol) && totalVol > 0 &&
      usdcVol === (n === 100 ? totalVol : 0);
    return (verified ? "" : "≈") + n + "%";
  }
  if (n > 99.99) return ">99.99%";
  if (n < 0.01) return "<0.01%";
  return Number(n.toFixed(2)) + "%";
}
