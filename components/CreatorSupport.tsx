export function CreatorSupport() {
  return (
    <dialog id="creator" aria-labelledby="support-title" aria-describedby="reason">
      <article tabIndex={-1}>
        <button className="dismiss-support" aria-label="Close support"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" width="18" height="18"><path d="M4 4l12 12M4 16 16 4"/></svg></button>
        <div className="heart-print" aria-hidden="true"><img width="180" height="136" src="/edition/support-heart.svg" alt="" /></div>
        <h2 id="support-title">Support the <em>creator</em></h2>
        <p id="reason">I’m Dora, the creator of AgentEconomy. Your support helps cover data and hosting costs so I can keep the dashboard free.</p>
        <div id="stable"><div id="currencies"><div className="asset-switch" role="group" aria-label="Currency">
          <button data-coin="USDC" aria-pressed="true"><svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="#2875c6"/><path d="M12 5.85a10.9 10.9 0 000 20.3M20 5.85a10.9 10.9 0 010 20.3M19.5 12.6q-.6-2.2-3.6-2.2c-4.6 0-5.3 5.1.1 5.5 5.5.5 4.7 5.8-.1 5.8-2.1 0-3.5-.7-3.9-2.5M16 8.3v2.1M16 21.8V24" fill="none" stroke="#fff" strokeWidth="1.75" strokeLinecap="round"/></svg>USDC</button>
          <button data-coin="USDT" aria-pressed="false"><svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="#26a17b"/><path fill="white" d="M7.5 7.5h17V11h-6.4v4l-2.1.1-2.1-.1v-4H7.5zM13.9 16.8h4.2v9h-4.2z"/><ellipse cx="16" cy="16" rx="10.6" ry="2.1" fill="none" stroke="white" strokeWidth="1"/><path d="M13.9 14.2h4.2v3.2h-4.2z" fill="white"/></svg>USDT</button>
        </div>
        <div className="chain-field">
         <button id="chain" className="network-choice" type="button" role="combobox" aria-controls="network-options" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="net-label net-choice">
          <span id="net-label">Network</span>
          <span className="network-value"><img id="net-logo" alt="" hidden /><b id="net-choice"></b><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg></span>
         </button>
         <div id="network-options" role="listbox" aria-label="Network" hidden></div>
        </div>
        </div><div className="code-wrap">
          <svg id="scan" role="img" aria-label="Receiving address" viewBox="0 0 41 41" width="185" height="185" shapeRendering="crispEdges">
            <rect width="41" height="41" fill="#fff"/><path fill="#132c22" id="modules"/>
          </svg>
        </div>
        <div id="receiving" aria-live="polite"></div>
        <div id="destination" tabIndex={0} aria-label="Receiving address"></div>
        <button id="copy-address">
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="7" y="7" width="10.5" height="10.5" rx="1.9"/><path d="M13 4.8V4a1.5 1.5 0 00-1.5-1.5H4A1.5 1.5 0 002.5 4v7.5A1.5 1.5 0 004 13h.8"/></svg>
          <span>Copy address</span>
        </button>
        <p role="status" id="notice"></p>
        <button id="other" className="alt-support">Other tokens <svg viewBox="0 0 16 16" stroke="currentColor" fill="none" strokeWidth="1.5" aria-hidden="true"><path d="M2 8h12m-5-5 5 5-5 5"/></svg></button>
          <button id="back" className="alt-support" hidden>← Back to USDC and USDT</button>
        </div>
        <p id="locked" role="alert" hidden>Address verification failed. Please close this page and do not send funds.</p>
      </article>
    </dialog>
  );
}
