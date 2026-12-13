import { DASHBOARD_URL } from "@/lib/site-data";
export function FooterSection(){
  return <div className="edition site-footer">
    <footer className="wrap">
      <div className="end-brand">
      <a className="wordmark" href="/" aria-label="Agent Economy home"><picture><source media="(prefers-reduced-motion: reduce)" srcSet="/edition/transfer-light-static.svg"/><img src="/edition/transfer-light.svg" alt="agenteconomy.to" width="1000" height="156"/></picture></a>
      <a className="plain" href={DASHBOARD_URL}>Open Dashboard <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11"></path></svg></a></div>
      <div className="end-col" id="protocols"><strong>Protocol guides</strong>
      <a href="/x402">x402</a>
      <a href="/erc-8004">ERC-8004</a>
      <a href="/virtuals-acp">Virtuals ACP</a>
      <a href="/olas">Olas</a>
      <a href="/tempo-mpp">Tempo MPP</a>
      <a href="/masumi">Masumi</a></div>
      <div className="end-col"><strong>Research</strong>
      <a href="/stats">Stats</a>
      <a href="/stats/x402-transactions">x402 transactions</a>
      <a href="/stats/is-x402-growing">x402 growth</a>
      <a href="/stats/how-concentrated-is-the-agent-economy">Concentration</a>
      <a href="/reports">Monthly reports</a>
      <a href="/data.json">JSON feed</a></div>
      <div className="end-col"><strong>Agent Economy</strong>
      <a href="/about">About</a>
      <a href="/methodology">Methodology</a>
      <a href="/data">Data API</a>
      <a href="https://github.com/realdora/agenteconomy">GitHub ↗</a>
      <a href="https://x.com/realdora_eth">X ↗</a></div></footer>
  </div>;
}
