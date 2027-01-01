import { DASHBOARD_URL } from "@/lib/site-data";

export function FooterSection(){
  return <div className="edition site-footer">
    <footer className="wrap">
      <div className="end-brand">
      <a className="wordmark" href="/" aria-label="Agent Economy home"><picture><source media="(prefers-reduced-motion: reduce)" srcSet="/edition/transfer-light-static.svg"/><img src="/edition/transfer-light.svg" alt="agenteconomy.to" width="1000" height="156"/></picture></a>
      <a className="plain" href={DASHBOARD_URL}>Open Dashboard <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11"></path></svg></a>
      <button data-creator type="button" aria-haspopup="dialog"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21 3.6 12.5C-2.8 5.2 6.4-1.6 12 5.9c5.6-7.5 14.8-.7 8.4 6.6Z"/></svg>Support the creator</button>
      <div className="end-social"><a href="https://github.com/realdora/agenteconomy">GitHub ↗</a>
      <a href="https://x.com/realdora_eth">X ↗</a></div></div>
      <div className="end-col"><strong>Research &amp; guides</strong>
      <a href="/research">All studies</a>
      <a href="/agentic-commerce">Commerce data</a>
      <a href="/reports">Monthly reports</a>
      <a href="/stats/guide">Guide to the agent economy</a>
      <a href="/stats">Stats directory</a>
      <a href="/learn">Learn</a>
      <a href="/stats/what-is-the-agent-economy">What is the agent economy?</a>
      <a href="/#sources">Data sources</a></div>
      <div className="end-col" id="protocols"><strong>Tracked protocols</strong>
      <a href="/x402">x402 · HTTP payments</a>
      <a href="/tempo-mpp">Tempo MPP · Channels</a>
      <a href="/erc-8004">ERC-8004 · Agent IDs</a>
      <a href="/virtuals-acp">Virtuals ACP · Jobs</a>
      <a href="/olas">Olas · Agent networks</a>
      <a href="/masumi">Masumi · Escrow</a></div>
      <div className="end-col"><strong>Live dashboard</strong>
      <a href={DASHBOARD_URL}>Overview</a>
      <a href={DASHBOARD_URL + "/agentic-commerce"}>Commerce &amp; retail</a>
      <a href={DASHBOARD_URL + "/standards-adoption"}>Web standards</a>
      <a href={DASHBOARD_URL + "/demand-developers"}>Demand &amp; SDKs</a>
      <a href={DASHBOARD_URL + "/agent-supply"}>Agents &amp; tools</a>
      <a href={DASHBOARD_URL + "/base-agentic"}>Base agentic</a>
      <a href={DASHBOARD_URL + "/market"}>Token market</a>
      </div>
      <div className="end-col"><strong>Data &amp; project</strong>
      <a href="/data">Data API</a>
      <a href="/data#mcp">Connect an AI assistant</a>
      <a href="/methodology">Methodology</a>
      <a href="/citations">Citations</a>
      <a href="/data.json">On-chain JSON</a>
      <a href="/web-sources.json">Web sources JSON</a>
      <a href="/feed.xml">RSS feed</a>
      <a href="/about">About</a>
      <button type="button" data-updates aria-expanded="false" aria-controls="whats-new">What’s new</button></div>
    </footer>
  </div>;
}
