import { DASHBOARD_URL } from "@/lib/site-data";
import type { dashboardTopics } from "@/lib/dashboard-topics";

type Topic = (typeof dashboardTopics)[number]["path"];
type Destination = Topic | "/methodology" | "/tempo-mpp" | "/masumi";
type Mark = [name: string, asset: string, destination?: Destination, height?: number, whiteAsset?: boolean];
type Row = { label: string; marks: Mark[] };

// Ecosystem context stays separate from the sources used to produce the charts.
const rows: Row[] = [
  {
    label: "Standards & protocols",
    marks: [
      ["Coinbase", "coinbase.svg"], ["Ethereum", "ethereum.svg", undefined, 26, true],
      ["Stripe", "stripe.svg"], ["Tempo", "tempo.svg", undefined, 24, true],
      ["Virtuals", "virtuals.png"], ["Olas", "olas.png"], ["Masumi", "/edition/masumi.svg"],
    ],
  },
  {
    label: "x402 ecosystem",
    marks: [
      ["Google", "google.png", undefined, 22], ["Visa", "visa.svg", undefined, 20, true], ["AWS", "aws.svg", undefined, 20],
      ["Circle", "circle.svg"], ["Anthropic", "anthropic.svg", undefined, 24, true], ["Vercel", "vercel.svg", undefined, 22, true],
    ],
  },
  {
    label: "On-chain data",
    marks: [
      ["Dune", "dune.svg", "/methodology"], ["Tempo RPC", "tempo.svg", "/tempo-mpp", 24, true],
      ["Koios", "koios.svg", "/masumi"], ["Solana RPC", "solana.png", "/agent-supply"],
    ],
  },
  {
    label: "Agents & services",
    marks: [
      ["x402 Bazaar", "x402.png", "/agent-supply"], ["MCP Registry", "mcp.svg", "/agent-supply", 22],
      ["Smithery archive", "smithery.png", "/agent-supply", 24], ["Virtuals API", "virtuals.png", "/agent-supply"],
    ],
  },
  {
    label: "Web & markets",
    marks: [
      ["Cloudflare Radar", "cloudflare.svg", "/standards-adoption"], ["OpenRouter", "openrouter.svg", "/demand-developers", 18],
      ["npm", "npm.svg", "/demand-developers", 22], ["PyPI", "pypi.svg", "/demand-developers"], ["CoinGecko", "coingecko.png", "/market"],
    ],
  },
];

export function SourceWall() {
  return (
    <section id="sources" className="source-wall wrap" aria-labelledby="wall-title">
      <h2 id="wall-title">The ecosystem <em>behind the data.</em></h2>
      <dl>
        {rows.map(({ label, marks }) => (
          <div className="source-row" key={label}>
            <dt>{label}</dt>
            <dd>
              {marks.map(([name, asset, destination, height = 24, whiteAsset]) => {
                const mark = <>
                  <img src={asset.startsWith("/") ? asset : "/logos/wall/" + asset} alt=""
                    className={whiteAsset ? "white-asset" : undefined} style={{ height }} />{name}
                </>;
                return destination
                  ? <a key={name} className="source-mark" href={DASHBOARD_URL + destination}>{mark}</a>
                  : <span key={name} className="source-mark">{mark}</span>;
              })}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
