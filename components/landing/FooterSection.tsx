import { DASHBOARD_URL } from "@/lib/site-data";
import { dashboardTopics } from "@/lib/dashboard-topics";

export function FooterSection(){
  return <div className="edition site-footer">
    <footer className="wrap">
      <div className="end-brand">
      <a className="wordmark" href="/" aria-label="Agent Economy home"><picture><source media="(prefers-reduced-motion: reduce)" srcSet="/edition/transfer-light-static.svg"/><img src="/edition/transfer-light.svg" alt="agenteconomy.to" width="1000" height="156"/></picture></a>
      <a className="plain" href={DASHBOARD_URL}>Open Dashboard <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11"></path></svg></a>
      <button data-creator type="button" aria-haspopup="dialog"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21 3.6 12.5C-2.8 5.2 6.4-1.6 12 5.9c5.6-7.5 14.8-.7 8.4 6.6Z"/></svg>Support the creator</button>
      <div className="end-social"><a href="https://github.com/realdora/agenteconomy">GitHub ↗</a>
      <a href="https://x.com/realdora_eth">X ↗</a></div></div>
      <div className="end-col" id="protocols"><strong>Protocol guides</strong>
      <a href="/x402">x402</a>
      <a href="/erc-8004">ERC-8004</a>
      <a href="/virtuals-acp">Virtuals ACP</a>
      <a href="/olas">Olas</a>
      <a href="/tempo-mpp">Tempo MPP</a>
      <a href="/masumi">Masumi</a></div>
      <div className="end-col"><strong>Dashboard</strong>
      <a href="/#explore">Protocol activity</a>
      <a href={DASHBOARD_URL + "/agentic-commerce"}>Agentic commerce</a>
      <a href={DASHBOARD_URL + "/base-agentic"}>Base agentic</a>
      {dashboardTopics.map(({ path, name }) => <a key={path} href={DASHBOARD_URL + path}>{name}</a>)}
      </div>
      <div className="end-col"><strong>Research</strong>
      <a href="/research">All studies</a>
      <a href="/learn">Learn</a>
      <a href="/research/who-checked-out">How AI shapes what we buy</a>
      <a href="/stats/what-is-the-agent-economy">What is the agent economy?</a>
      <a href="/agentic-commerce">Commerce data</a>
      <a href="/stats">Stats</a>
      <a href="/stats/x402-transactions">x402 transactions</a>
      <a href="/stats/is-x402-growing">x402 growth</a>
      <a href="/stats/how-concentrated-is-the-agent-economy">Concentration</a>
      <a href="/reports">Monthly reports</a>
      <a href="/#sources">Data sources</a></div>
      <div className="end-col"><strong>Data & project</strong>
      <a href="/data">Data API</a>
      <a href="/data#mcp">Connect an AI assistant</a>
      <a href="/data.json">On-chain JSON</a>
      <a href="/web-sources.json">Web sources JSON</a>
      <a href="/about">About</a>
      <a href="/citations">Citations</a>
      <a href="/methodology">Methodology</a>
      <button type="button" data-updates aria-expanded="false" aria-controls="whats-new">What’s new</button></div>
    </footer>
  </div>;
}
