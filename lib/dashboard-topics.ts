// Public dashboard routes only. Discovery candidates are not published feeds.
export const dashboardTopics = [
  {
    path: "/agent-supply",
    name: "Agent supply",
    summary: "Compare x402 providers, MCP servers and agent listings.",
    icon: "M3 5h7v7H3z M14 5h7v7h-7z M3 16h7v7H3z M14 19.5h7 M17.5 16v7",
  },
  {
    path: "/standards-adoption",
    name: "Standards adoption",
    summary: "See how often web scans detect UCP, x402 and other standards.",
    icon: "M3 4h18v16H3z M3 9h18 M8 14l3 3 5-5",
  },
  {
    path: "/demand-developers",
    name: "Demand & developers",
    summary: "Follow model usage on OpenRouter and payment SDK downloads.",
    icon: "M7 6l-5 6 5 6 M17 6l5 6-5 6 M14 3l-4 18",
  },
  {
    path: "/market",
    name: "Market",
    summary: "Check agent token prices, market caps and trading volume.",
    icon: "M3 21V13 M9 21V4 M15 21V10 M21 21V6",
  },
] as const;
