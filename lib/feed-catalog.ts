export const feeds = [
  ["commerce-disclosures.json", "Company announcements, publication dates, reporting periods, primary links and limits. Updated when disclosures are reviewed.", "Agentic commerce disclosures"],
  ["web-sources.json", "Service directories, weekly domain scans, SDK downloads, model usage and markets. Includes Masumi and Solana records.", "Web adoption and supplementary network sources"],
  ["data.json", "Protocol activity including x402 payments, jobs, registrations and payment channel events.", "Public blockchain activity"],
  ["coverage-extensions.json", "Virtuals ACP V2 jobs and ERC-8004 registration sources, with coverage notes.", "Job and registration coverage"],
  ["tempo-data.json", "Channel events, payers and payees on Tempo. These observations overlap the Tempo series in data.json.", "Tempo payment channels"],
  ["monthly-reports.json", "Frozen monthly editions with dates, revisions, comparable changes and the observations behind each figure.", "Monthly report evidence"],
] as const;
