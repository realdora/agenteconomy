// The six protocols listed in the homepage's structured data. Figures live on
// the protocol pages, so this list needs no feed.
const rows = [
  { name: "x402", desc: "HTTP 402 payment standard for agents", href: "/x402" },
  { name: "ERC-8004", desc: "Trust layer for AI agents", href: "/erc-8004" },
  { name: "Virtuals ACP", desc: "Agent Commerce Protocol", href: "/virtuals-acp" },
  { name: "Olas", desc: "Autonomous agent network", href: "/olas" },
  { name: "Tempo MPP", desc: "Machine Payments Protocol", href: "/tempo-mpp" },
  { name: "Masumi", desc: "Escrow agent payments on Cardano", href: "/masumi" },
];

export function getProtocolIndex() {
  return { rows };
}
