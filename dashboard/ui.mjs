// Shared visual language and application shell
import { readFileSync } from 'node:fs'
const asset = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const CSS = asset('dashboard.css')
const JS = asset('dashboard.js')
const paths = {
  index: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  'x402':'M3 8h17l-4-4M21 16H4l4 4',
  olas:'M2 12c3-10 7-10 10 0s7 10 10 0M2 12c3 10 7 10 10 0s7-10 10 0',
  'virtuals-acp':'M4 7l8-4 8 4v10l-8 4-8-4z M4 7l8 5 8-5M12 12v9M8 5l8 5',
  'erc-8004':'M2 5h20v14H2z M5 15q3-4 6 0 M10 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0M14 10h5m-5 4h3',
  'tempo-mpp':'M3 14l5-8h4l-3 5h5l-3 7 10-11',
  'base-agentic':'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0h12',
  masumi:'M12 2l9 5v10l-9 5-9-5V7z M12 7l5 8H7z',
  market:'M3 19V5m0 14h18M6 14l4-5 4 3 6-7m-5 0h5v5',
  'agent-supply':'M12 3L2 8l10 5 10-5z M3 12l9 5 9-5M3 16l9 5 9-5',
  'standards-adoption':'M4 4h16v16H4z M8 12l3 3 5-6',
  'demand-developers':'M2 12h5l3-9 4 18 3-9h5',
  methodology:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  'data-api':'M7 6l-5 6 5 6M17 6l5 6-5 6M14 3l-4 18',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  menu:'M3 6h18M3 12h18M3 18h18', close:'M5 5l14 14M19 5L5 19',
  arrow:'M5 12h14m-6-6 6 6-6 6', next:'M9 6l6 6-6 6', down:'M6 9l6 6 6-6',
  open:'M5 19 19 5M6 5h13v13', pause:'M8 5v14M16 5v14', play:'M7 4l12 8-12 8z',
  bars:'M4 20v-6m5 6V7m5 13V3m5 17V9', line:'M2 17l6-8 4 4 4-7 6 4',
  dollar:'M17 7c-1-4-11-4-11 1s12 3 12 8-11 6-12 1M12 2v20',
  chains:'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  sort:'M8 20V4L4 8m12-4v16l4-4', info:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 12v4M12 8v.3'
}
export const icon = (id, size=17) => `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[id]}"/></svg>`

const logo = '<a class="logo" href="/" aria-label="Agent Economy home"><picture><source media="(prefers-reduced-motion: reduce)" srcset="/assets/transfer-light-static.svg"><img src="/assets/transfer-light.svg" alt="agenteconomy.to" width="1000" height="156"></picture></a>'
const dark = asset('assets/transfer-dark-static.svg')
const face = (side, x) => `<g transform="translate(${x} 104) scale(.098 -.098) translate(-275 -262)">${dark.match(new RegExp('<path class="ae-'+side+'"[^>]+>'))[0]}</g>`
// Twin agent glyphs from the Transfer wordmark. Curves are illustrative, outside the data plot.
export const artwork = `<svg class="art" viewBox="0 0 500 190" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
<defs>
<pattern id="grid" width="17" height="17" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".95" fill="#97d1ba" opacity=".28"/></pattern>
<linearGradient id="wire"><stop stop-color="#51e4b0" stop-opacity="0"/><stop offset=".45" stop-color="#51e4b0" stop-opacity=".85"/><stop offset="1" stop-color="#51e4b0" stop-opacity=".35"/></linearGradient>
<radialGradient id="halo"><stop stop-color="#029065" stop-opacity=".32"/><stop offset="1" stop-color="#029065" stop-opacity="0"/></radialGradient>
</defs>
<ellipse cx="288" cy="93" rx="245" ry="180" fill="url(#halo)"/><rect width="500" height="190" fill="url(#grid)"/>
<g fill="none" stroke="url(#wire)" stroke-width=".8">${Array.from({length:24},(_,i)=>`<path d="M0 ${66+i*6} C100 ${-34+i*10} 90 ${104-i*2.7} 190 104 S290 ${234-i*4} 370 104 S465 ${32+i*7.2} 520 ${-35+i*6}"/>`).join('')}</g>
<path d="M190 104 Q280 -40 370 104" stroke="#51e4b0" fill="none" stroke-dasharray="3 5" stroke-width="1.5"/>
${[190,370].map(x=>`<circle cx="${x}" cy="104" r="36" fill="#152621" stroke="#51e4b0" stroke-opacity=".45"/><circle cx="${x}" cy="104" r="41" fill="none" stroke="#51e4b0" stroke-opacity=".25"/>`).join('')}
${face('left',190)}${face('right',370)}
<circle cx="280" cy="32" r="13" fill="#51e4b0" opacity=".17"/><circle cx="280" cy="32" r="7" fill="#51e4b0"/></svg>`

export function page(slug, title, content, nav, analytics, date, subtitle) {
  const overview=slug==='index'
  const group=nav.find(g=>g.items.some(([s])=>s===slug))
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow">
<link rel="icon" href="/assets/agent.svg"><link rel="canonical" href="https://dashboard.agenteconomy.to/${overview?'':slug}">
<title>${title} · Agent Economy Dashboard</title><style>${CSS}</style>${analytics}</head><body>
<a class="skip" href="#main">Skip to data</a><div class="scrim"></div>
<aside class="side" id="sidebar"><div class="brand">${logo}<button class="close" aria-label="Close navigation">${icon('close')}</button></div>
<nav class="nav" aria-label="Dashboard">
${nav.map(g => (g.group ? `<div class="h">${g.group}</div>` : '') + g.items.map(([s, l]) => `<a href="${s === 'index' ? '/' : '/' + s}"${s === slug ? ' class="on" aria-current="page"' : ''}>${icon(s)}${l}</a>`).join('')).join('')}
</nav>
<section class="press" aria-label="Media coverage"><div class="h">Featured in</div>
<a class="press-link" href="https://thedefiant.io/news/defi/cloudflare-wallets-ai-agents-stablecoin-x402" target="_blank" rel="noopener noreferrer" aria-label="Read the coverage in The Defiant (opens in a new tab)"><img src="/assets/the-defiant.png" width="576" height="163" alt="The Defiant"></a></section></aside>
<div class="topbar"><button class="burger" aria-controls="sidebar" aria-expanded="false" aria-label="Open navigation">${icon('menu',21)}</button>${logo}</div>
<main id="main" class="main">
<header class="pagebar"><div>${group.group?`<a class="crumb" href="/">Overview ${icon('next',12)} ${group.group}</a>`:''}<h1>${overview?'Overview':title}</h1></div>
<div class="tools"><span class="stamp"><span class="dot"></span>Updated ${date}</span>
<details class="export"><summary>${icon('download',16)} Export<span> data</span>${icon('down',13)}</summary>
<div class="menu"><a href="/data.json" download>On-chain JSON ${icon('download')}</a><a href="/web-sources.json" download>Web sources JSON ${icon('download')}</a><a href="/monthly-reports.json" download>Monthly reports JSON ${icon('download')}</a><a href="/data-api">Data API ${icon('arrow')}</a></div></details></div></header>
${subtitle ? `<p class="subtitle">${subtitle}</p>` : ''}
${content}
<footer class="foot"><a href="https://agenteconomy.to">agenteconomy.to ${icon('open',13)}</a><a href="/methodology">Methodology</a><a href="/data-api">Data API</a></footer>
</main><script>${JS}</script></body></html>`
}
