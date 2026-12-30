// Shape of web-sources.json. lib/activity-feed.ts fetches it.

export type TokenRow = {
  label: string;
  symbol: string;
  note: string;
  mcap: number;
  change24h: number;
};

export type TokenCategory = { name: string; mcap: number; vol24h: number };

export type DevComponent = { registry: string; pkg: string; weeklyAvg4w: number };

// Agent-standard web-adoption scan (Cloudflare Radar, weekly). Values are RAW
// domain counts; share = value / meta.successfulDomains. prevMonth may be null.
export type StandardsCheck = { check: string; value: number };
export type StandardsAdoption = {
  asOf: string | null;
  rows: StandardsCheck[];
  meta: {
    date: string;
    totalDomains: number;
    successfulDomains: number;
    normalization?: string;
    lastUpdated?: string;
  };
  prevMonth: { date: string; rows: StandardsCheck[] } | null;
  note?: string;
};

// Demand-side inference context (OpenRouter, off-chain). Tokenizer-specific —
// totals are not comparable across models.
export type InferenceDay = { date: string; tokens: number };
export type InferenceDemand = {
  asOf: string | null;
  windowDays: number;
  days: InferenceDay[];
  totalTokens: number;
  attribution: string;
  note?: string;
};

// Solana agent registries via getProgramAccounts (public RPC). Upper bounds.
export type SolanaRegistry = { key: string; label: string; program: string; accounts: number };
export type SolanaAgents = {
  asOf: string | null;
  registries: SolanaRegistry[];
  totalAccounts: number;
  note?: string;
};

// x402 settlement token split (Bitquery). One concrete shape: the feed publishes
// the USDC share as a percent (0–100) directly — no client-side derivation.
export type X402TokenSplit = {
  asOf: string;
  windowDays: number;
  usdcSharePct: number;
  totalPayments?: number;
  note?: string;
};

export type WebSourcesData = {
  staleSections?: string[];
  updatedAt: string | null;
  agentTokens: {
    basketMcap: number;
    basketVol24h: number;
    basket: TokenRow[];
    categories: TokenCategory[];
  };
  x402CatalogCheck?: {
    mode?: "daily-v1"; startedAt?: string; checkedAt: string; failedScans: number;
    missingReports?: number; reportProblem?: string; reported?: { total: number; asOf: string };
    scan?: { startedAt: string; checkedAt: string; runId?: string };
  };
  x402Services?: { asOf: string; uniqueProviders: number; totalListings: number; reportedTotal?: number;
    top2ListingSharePct?: number; top2SharePct?: number };
  agentSupply: { officialMcpServers: number; smitheryMcpServers: number; asOf?: string; smitheryAsOf?: string; walk?: { exhausted?: boolean; count?: number; pages?: number; sha256?: string } };
  virtuals: {
    launchedAgents: number;
    asOf?: string;
    launchedAsOf?: string;
    acpAsOf?: string;
    staleParts?: string[];
    aggregates?: { asOf: string; grossAgenticUsd: number; totalJobs: number; successfulJobs: number };
    acpRegisteredAgents: number;
    grossAgenticUsd: number;
    totalJobs: number;
    successfulJobs: number;
  };
  devAdoption: { totalWeeklyAvg4w: number; components: DevComponent[] };
  masumi: { totalTxs: number };
  // Added after the original six sections.
  standardsAdoption?: StandardsAdoption;
  inferenceDemand?: InferenceDemand;
  solanaAgents?: SolanaAgents;
  x402TokenSplit?: X402TokenSplit;
};
