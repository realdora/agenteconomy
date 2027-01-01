import { chartDistribution } from './distribution.mjs'
import { chartTools } from './chart-tools.mjs'
import { protocolMark } from './marks.mjs'
// Shared visual language and application shell
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
const asset = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const wordmark=mode=>'data:image/svg+xml;base64,'+Buffer.from(asset('assets/transfer-'+mode+'-static.svg')).toString('base64')
// The support module is the same reviewed file as the website's public/edition/creator.js.
const creatorIntegrity = 'sha384-TzXR60Nx+0CEFzObnuw7Xvzb7ZTxT4PyGC0rCip1EtYKEUkXZeAkOEhEP3vi+7uU'
if ('sha384-'+createHash('sha384').update(asset('assets/creator.js')).digest('base64') !== creatorIntegrity)
  throw new Error('Review the creator script against approved destinations before updating its integrity value')
const creatorPanel = asset('creator.html')
const CSS = asset('dashboard.css') + '\n' + asset('updates.css') + '\n' + asset('studio.css') + '\n' + asset('creator.css')
const JS = asset('dashboard.js') + '\n' + asset('updates.js') + '\n' + chartTools.toString() + '\n' + chartDistribution.toString() + '\n' + asset('studio.js') + '\n' + asset('source-form.js')
const paths = {
  code:'M7 6l-5 6 5 6m10-12 5 6-5 6M14 4l-4 16',
  moon:'M20 15.5A9 9 0 0 1 8.5 4 9 9 0 1 0 20 15.5Z',
  plus:'M12 5v14M5 12h14', camera:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0',
  calendar:'M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4 M8 14h2 M14 14h2 M8 17h2',
  index: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  'x402':'M3 8h17l-4-4M21 16H4l4 4',
  olas:'M2 12c3-10 7-10 10 0s7 10 10 0M2 12c3 10 7 10 10 0s7-10 10 0',
  'virtuals-acp':'M4 7l8-4 8 4v10l-8 4-8-4z M4 7l8 5 8-5M12 12v9M8 5l8 5',
  'erc-8004':'M2 5h20v14H2z M5 15q3-4 6 0 M10 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0M14 10h5m-5 4h3',
  'tempo-mpp':'M3 14l5-8h4l-3 5h5l-3 7 10-11',
  'base-agentic':'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0h12',
  masumi:'M12 2l9 5v10l-9 5-9-5V7z M12 7l5 8H7z',
  'agentic-commerce':'M4 8h16l1 13H3L4 8Z M8 10V7a4 4 0 0 1 8 0v3',
  market:'M3 21V13 M9 21V4 M15 21V10 M21 21V6',
  'agent-supply':'M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v7H3z M14 18.5h7 M17.5 15v7',
  'standards-adoption':'M3 4h18v16H3z M3 9h18 M8 14l3 3 5-5',
  'demand-developers':'M7 6l-5 6 5 6 M17 6l5 6-5 6 M14 3l-4 18',
  methodology:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  'data-api':'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  menu:'M3 6h18M3 12h18M3 18h18', close:'M5 5l14 14M19 5L5 19',
  arrow:'M5 12h14m-6-6 6 6-6 6', next:'M9 6l6 6-6 6', down:'M6 9l6 6 6-6',
  open:'M5 19 19 5M6 5h13v13', pause:'M8 5v14M16 5v14', play:'M7 4l12 8-12 8z',
  bars:'M4 20v-6m5 6V7m5 13V3m5 17V9', line:'M2 17l6-8 4 4 4-7 6 4',
  dollar:'M17 7c-1-4-11-4-11 1s12 3 12 8-11 6-12 1M12 2v20',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  chains:'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  sort:'M8 20V4L4 8m12-4v16l4-4', info:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 12v4M12 8v.3'
}
export const icon = (id, size=17) => `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[id]}"/></svg>`

// Only the paired Preview is allowed to override website navigation.
const previewSite = process.env.AE_PREVIEW_WEBSITE || ''
const website = previewSite === 'http://127.0.0.1:5188' && process.env.AE_LOCAL_REVIEW==='1'
  ? previewSite : /^https:\/\/agenteconomy-v4-[a-z0-9-]+\.vercel\.app$/.test(previewSite)
  ? previewSite : 'https://agenteconomy.to'
const newsButton = `<button class="news-trigger" type="button" aria-controls="whats-new" aria-expanded="false" aria-label="What’s new" title="What’s new" data-updates><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true"><path d="M3 9h5l12-5v16L8 15H3zM8 9v6M4 15l2 6h4l-2-6"/></svg><span>What’s new</span></button>`
// Keep Support the creator first. Update the entries and release version on both hosts for every product release.
const newsPanel = `<aside id="whats-new" data-version="edition-chatgpt-20270101" aria-labelledby="news-heading" hidden>
  <div class="news-date">January 2027</div>
  <h2 id="news-heading">What’s new</h2>
  <button type="button" aria-label="Close updates" data-dismiss><svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg></button>
  <div class="news-entries">
    <button type="button" class="support-pin" data-creator aria-haspopup="dialog" aria-controls="creator"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21 3.6 12.5C-2.8 5.2 6.4-1.6 12 5.9c5.6-7.5 14.8-.7 8.4 6.6Z"/></svg><strong>Support the creator</strong></button>
    <a href="https://chatgpt.com/plugins/plugin_asdk_app_6b2720c67d588191aafff10bfaa31178" target="_blank" rel="noopener noreferrer"><strong>Use AgentEconomy in ChatGPT</strong><span>Ask about agent payments, jobs or adoption and get figures with dates and source links.</span></a>
    <a href="/#latest-readings"><strong>Four trends in Overview</strong><span>Switch between x402, ERC-8004, Virtuals ACP and Tempo MPP without leaving the page.</span></a>
    <a href="/agent-supply"><strong>Agents and tools, counted separately</strong><span>Check each source’s date and see how x402 listings are distributed across domains.</span></a>
    <a href="${website}/citations"><strong>Who cites our data?</strong><span>Find our data in the 2027 outlooks from Coinbase Institutional and Sygnum Bank, alongside reporting and tools.</span></a>
    <a href="${website}/research"><strong>Two revised studies on AI shopping</strong><span>See why an AI-assisted sale can look like a click, and how AI shapes what people buy before they reach checkout.</span></a>
    <a href="${website}/data/usage-v1"><strong>Check the terms before you reuse data</strong><span>See which license or terms apply to each source. Cloudflare Radar data carries a non-commercial license.</span></a>
    <a href="/virtuals-acp"><strong>Current figures and historical data</strong><span>Check the last Bazaar refresh, see which Virtuals totals are historical and review past ERC-8004 differences.</span></a>
    <a href="${website}/research/ucp-adoption"><strong>Why an AI-assisted sale can look like a click</strong><span>The Universal Commerce Protocol (UCP) lets shoppers fill a cart on Google and pay on a store’s website. Google’s cart transfer report can’t tell a sale from an abandoned cart.</span></a>
    <a href="${website}/stats"><strong>Explore the new Stats directory</strong></a>
    <a href="${website}/data#mcp"><strong>AI assistant setup guides</strong></a>
    <a href="${website}/reports/2026-11"><strong>Share November’s findings</strong><span>The new share card pairs payment and registration trends with Visa’s issuer figures.</span></a>
    <a href="/agent-supply"><strong>Source dates</strong><span>Check when MCP and Virtuals figures were last verified. Smithery is now shown as a historical snapshot.</span></a>
    <a href="/x402#activity"><strong>Share a chart with its source</strong><span>Open a chart snapshot and choose Copy source link to send readers straight to the chart.</span></a>
    <a href="${website}/learn"><strong>Learn</strong></a>
    <a href="${website}/research/who-checked-out"><strong>How AI shapes what we buy</strong><span>Why shoppers switch brands even when they place the order themselves.</span></a>
    <a href="/x402#activity"><strong>Embed &amp; cite charts</strong><span>Share a chart that updates with the dashboard or keep a fixed copy.</span></a>
    <a href="${website}/stats/what-is-the-agent-economy"><strong>What is the agent economy?</strong><span>Follow an agent from finding a service to paying for it, with links to the data behind each step.</span></a>
    <a href="#submit-source"><strong>Submit a source</strong><span>Suggest a dataset, report or protocol directly from the dashboard.</span></a>
    <a href="${website}/agentic-commerce"><strong>Agentic commerce</strong><span>Follow weekly web signals and read dated disclosures from Visa, Shopify and other companies.</span></a>
    <a href="/standards-adoption"><strong>Agentic commerce on the web</strong><span>See how many sites Cloudflare Radar detects with UCP, x402 and other standards each week.</span></a>
    <a href="/x402"><strong>Celo joins the x402 daily breakdown</strong><span>Daily activity includes the Celo facilitator signer from December 12.</span></a>
    <a href="https://www.fireblocks.com/blog/agent-economy-numbers-x402-data" target="_blank" rel="noopener noreferrer"><strong>In the press</strong><span>See how Fireblocks used our x402 data in its research on agent payments.</span></a>
  </div>
  <label class="news-preference">
    <input type="checkbox" data-until-update checked />
    Don’t show again until the next update
  </label>
</aside>`

const logo = `<a class="logo" href="${website}/" aria-label="Agent Economy home"><picture><source media="(prefers-reduced-motion: reduce)" srcset="/assets/transfer-light-static.svg"><img src="/assets/transfer-light.svg" alt="agenteconomy.to" width="1000" height="156"></picture></a>`
export function page(slug, title, content, nav, analytics, date, subtitle) {
  const overview=slug==='index'
  const supply=slug==='agent-supply'
  const extraCSS=overview||supply ? asset('readings.css')+asset(overview?'overview.css':'supply.css') : ''
  const group=nav.find(g=>g.items.some(([s])=>s===slug))
  return `<!doctype html><html lang="en" data-dark-mark="${wordmark('dark')}" data-light-mark="${wordmark('light')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow">
<link rel="icon" href="/assets/agent.svg"><link rel="canonical" href="https://dashboard.agenteconomy.to/${overview?'':slug}">
<meta name="theme-color" content="#faf8f4">
<script>${asset('theme.js')}</script>
<meta name="description" content="${(subtitle || title+' · AgentEconomy figures, sources and coverage.').replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;')}">
<title>${title} · Agent Economy Dashboard</title><style>${CSS}${extraCSS}</style>${analytics}</head><body>
<a class="skip" href="#main">Skip to data</a><div class="scrim"></div>
<aside class="side" id="sidebar"><div class="brand">${logo}<button class="close" aria-label="Close navigation">${icon('close')}</button></div>
<div class="side-body"><nav class="nav" aria-label="Dashboard">
${nav.map(g => (g.group ? `<div class="h">${g.group}</div>` : '') + g.items.map(([s, l, sitePath, iconId]) => `<a href="${sitePath ? website + sitePath : (s === 'index' ? '/' : '/' + s)}"${s === slug ? ' class="on" aria-current="page"' : ''}>${protocolMark(s) || icon(iconId || s,18)}${l}</a>`).join('')).join('')}
</nav>
<section class="press" aria-labelledby="cited-title">
  <div class="h"><span id="cited-title">Cited by</span><a class="press-all" href="${website}/citations">View all citations ${icon('open',13)}</a></div>
  <div class="press-marks">
    <a class="cite-coinbase" href="https://assets.ctfassets.net/k3n74unfin40/4DwPYtLxv44fhM53aaiYF2/4cfb0877b5e3506d76fb2132d4c67806/CB_CryptoMarketOutlook_2027.pdf#page=19" target="_blank" rel="noopener noreferrer"
      title="Coinbase Institutional · 2027 Crypto Market Outlook" aria-label="Coinbase Institutional · 2027 Crypto Market Outlook (opens in a new tab)">
      <img src="/assets/coinbase-institutional-horizontal.svg" alt="Coinbase Institutional" width="216" height="18">
    </a>
    <a class="cite-circle" href="https://www.circle.com/executiveinsights/circle-2026-year-in-review" target="_blank" rel="noopener noreferrer"
      title="Circle · The Year Money Started Working Like the Internet" aria-label="Circle · The Year Money Started Working Like the Internet (opens in a new tab)">
      <img src="/assets/circle.svg" alt="Circle" width="111" height="28">
    </a>
    <a class="cite-rothschild" href="https://am.eu.rothschildandco.com/en/news/blockchain-cryptography-under-scrutiny-adoption-accelerating/" target="_blank" rel="noopener noreferrer"
      title="Rothschild &amp; Co Asset Management · Blockchain: Cryptography under scrutiny, adoption accelerating" aria-label="Rothschild &amp; Co Asset Management · Blockchain: Cryptography under scrutiny, adoption accelerating (opens in a new tab)">
      <img src="/assets/rothschild-am.svg" alt="Rothschild &amp; Co Asset Management" width="241" height="43">
    </a>
    <a class="cite-sygnum" href="https://www.sygnum.com/wp-content/uploads/2026/11/Sygnum-Sygnal-Outlook-Report-2027-FINALS-2.pdf#page=20" target="_blank" rel="noopener noreferrer"
      title="Sygnum Bank · Sygnal 2027 Outlook Report" aria-label="Sygnum Bank · Sygnal 2027 Outlook Report (opens in a new tab)">
      <img src="/assets/sygnum.svg" alt="Sygnum Bank" width="638" height="108">
    </a>
    <a class="cite-fireblocks" href="https://www.fireblocks.com/blog/agent-economy-numbers-x402-data" target="_blank" rel="noopener noreferrer"
      title="Fireblocks · The Agent Economy by the Numbers: 2026 Data, Trends, and Blind Spots" aria-label="Fireblocks · The Agent Economy by the Numbers: 2026 Data, Trends, and Blind Spots (opens in a new tab)">
      <img src="/assets/fireblocks.svg" alt="Fireblocks" width="1139" height="192">
    </a>
    <a class="cite-weiss" href="https://weissratings.com/en/weiss-crypto-daily/chatgpt-shops-with-a-card-but-visa-has-a-crypto-payment-plan-too" target="_blank" rel="noopener noreferrer"
      title="Weiss Ratings · ChatGPT Shops with a Card. But Visa Has a Crypto Payment Plan, Too" aria-label="Weiss Ratings · ChatGPT Shops with a Card. But Visa Has a Crypto Payment Plan, Too (opens in a new tab)">
      <img src="/assets/weiss-ratings.svg" alt="Weiss Ratings" width="285" height="61">
    </a>
    <a class="cite-defiant" href="https://thedefiant.io/news/defi/cloudflare-wallets-ai-agents-stablecoin-x402" target="_blank" rel="noopener noreferrer"
      title="The Defiant · Cloudflare Launches Stablecoin Wallets for AI Agents, Opens cloudflare.pay Handles" aria-label="The Defiant · Cloudflare Launches Stablecoin Wallets for AI Agents, Opens cloudflare.pay Handles (opens in a new tab)">
      <img src="/assets/the-defiant.png" alt="The Defiant" width="576" height="163">
    </a>
    <a class="cite-insider" href="https://stablecoininsider.org/erc-8004/" target="_blank" rel="noopener noreferrer"
      title="Stablecoin Insider · ERC-8004: Agent IDs for Stablecoin Payments, Explained" aria-label="Stablecoin Insider · ERC-8004: Agent IDs for Stablecoin Payments, Explained (opens in a new tab)">
      <img src="/assets/stablecoin-insider.png" alt="Stablecoin Insider" width="500" height="500">
    </a>
    <a class="cite-eco" href="https://eco.com/support/en/articles/14845480-mcp-and-payments-a-2026-guide" target="_blank" rel="noopener noreferrer"
      title="Eco · MCP and Payments: A 2026 Guide" aria-label="Eco · MCP and Payments: A 2026 Guide (opens in a new tab)">
      <img src="/assets/eco.svg" alt="Eco" width="67" height="22">
    </a>
  </div>
</section></div><button class="theme-switch" data-theme-toggle role="switch" aria-checked="false">${icon('moon',17)} Dark mode<i></i></button></aside>
<div class="topbar"><button class="burger" aria-controls="sidebar" aria-expanded="false" aria-label="Open navigation">${icon('menu',21)}</button><button type="button" class="theme-quick" data-theme-toggle>
        <span class="to-dark">Switch to dark mode</span>
        <span class="to-light">Switch to light mode</span>
        <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <path class="to-dark" d="M20.5 14.4A9 9 0 0 1 9.6 3.5a8.8 8.8 0 1 0 10.9 10.9Z" />
          <path class="to-light" d="M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
        </svg>
      </button>${newsButton}${logo}</div>
<main id="main" class="main">
<header class="pagebar"><div>${group.group?`<a class="crumb" href="/">Overview ${icon('next',12)} ${group.group}</a>`:''}<h1>${protocolMark(slug)}${overview?'Overview':title}</h1></div>
<div class="tools"><span class="stamp">${supply?'Dates in UTC':'<span class="dot"></span>Updated '+date}</span>${newsButton}
<button id="submit-source" class="submit-source" aria-haspopup="dialog" aria-controls="suggest" aria-label="Submit a source" data-open="suggest">${icon("plus",15)} Submit<span> a source</span></button></div></header>
${subtitle ? `<p class="subtitle">${subtitle}</p>` : ''}
${content}
<footer class="foot"><a href="${website}">agenteconomy.to ${icon('open',13)}</a><a href="${website}/research">Research ${icon('open',13)}</a><a href="${website}/reports">Reports ${icon('open',13)}</a><a href="/methodology">Sources &amp; pipeline</a><a href="/data-api">Feeds &amp; API</a><details class="export"><summary>${icon('download',16)} Export<span> data</span>${icon('down',13)}</summary>
<div class="menu"><a href="/data.json" download>On-chain JSON ${icon('download')}</a><a href="/web-sources.json" download>Web sources JSON ${icon('download')}</a><a href="/monthly-reports.json" download>Monthly reports JSON ${icon('download')}</a><a href="/data-api">Data API ${icon('arrow')}</a></div></details></footer>
</main>${newsPanel}${creatorPanel}
<dialog id="suggest" aria-labelledby="suggest-heading" aria-describedby="suggest-copy">
 <div class="dialog-top"><h2 id="suggest-heading" tabindex="-1" autofocus>Submit a source</h2><button aria-label="Close" data-close>${icon('close',19)}</button></div>
 <p id="suggest-copy">Only the source name is required.</p>
 <form method="dialog" novalidate>
  <div class="source-fields">
   <label>Source name<input name="source" placeholder="e.g. Visa Intelligent Commerce" required maxlength="120" autocomplete="off"></label>
   <label>Your email <small>Optional</small><input type="email" name="email" placeholder="you@company.com" maxlength="254" autocomplete="email"></label>
   <label class="wide">Public link <small>Optional</small><span class="source-url">${icon('chains',17)}<input name="url" inputmode="url" placeholder="https://" maxlength="2048" autocapitalize="off" spellcheck="false" autocomplete="off"></span></label>
   <label class="wide">What should we track? <small>Optional</small><textarea name="notes" placeholder="Which metric, network or trend matters?" maxlength="1500" rows="4"></textarea></label>
   <input type="text" name="fax" autocomplete="off" tabindex="-1" aria-hidden="true" hidden>
  </div>
  <p class="source-error" id="source-error" role="alert"></p>
  <div class="source-actions">
   <small>${icon('lock',15)}<span>Sent privately for review</span></small>
   <button type="submit"><span>Send suggestion</span> ${icon('arrow',17)}</button>
  </div>
 </form>
 <div class="source-result" hidden>
  <p role="status"></p>
  <div class="source-actions"><button type="button" data-close>Done</button></div>
 </div>
</dialog>
<dialog id="reuse" aria-labelledby="reuse-heading">
 <div class="dialog-top"><h2 id="reuse-heading">Embed &amp; cite</h2><button aria-label="Close" data-close>${icon('close')}</button></div>
 <div class="share-modes" role="group" aria-label="Sharing format"><button data-kind="live">Auto-update</button><button data-kind="fixed">Fixed image</button><button data-kind="cite">Citation</button></div>
 <img class="figure-preview" alt="" width="730" height="400">
 <p></p><textarea readonly spellcheck="false" rows="3" wrap="soft"></textarea>
 <div class="action-row"><button data-copy-text>Copy HTML</button><a data-vector download>Save SVG</a><small role="status"></small></div>
</dialog>
<dialog id="snapshot" aria-labelledby="shot-heading">
 <div class="dialog-top"><h2 id="shot-heading">Chart snapshot</h2><button aria-label="Close" data-close>${icon('close')}</button></div>
 <canvas width="1600" height="900" aria-label="Chart preview"></canvas>
 <div class="action-row"><button data-save>${icon('download',16)} Save PNG</button><button data-copy>Copy image</button><button data-source-link>Copy source link</button><button data-share hidden>Share</button><small role="status"></small></div>
</dialog>
<dialog id="dates" aria-labelledby="dates-heading">
 <form><div class="dialog-top"><h2 id="dates-heading">Date range</h2><button type="button" aria-label="Close" data-close>${icon('close')}</button></div>
 <label>From<input type="date" name="start" required></label><label>Through<input type="date" name="end" required></label>
 <div class="action-row"><button>Apply range</button><button type="button" data-close>Cancel</button></div></form>
</dialog><script>${JS}
${overview?asset('readings.js'):''}</script><script src="/assets/creator.js" integrity="${creatorIntegrity}"></script></body></html>`
}
