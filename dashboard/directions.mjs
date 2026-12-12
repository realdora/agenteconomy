const logos = {
  x402:'x402.png', olas:'olas.png', 'virtuals-acp':'virtuals.png',
  'tempo-mpp':'tempo.svg', 'base-agentic':'base.svg'
}

export function protocolMark(slug) {
  if (logos[slug]) return `<img class="protocol-mark" src="/assets/${logos[slug]}" width="30" height="30" alt="">`
  return `<span aria-hidden="true" class="protocol-code">${slug==='masumi'?'MAS':'8004'}</span>`
}

export const picker = `<div class="direction-picker" role="group" aria-label="Compare overview designs"><button type="button" data-look="edition" aria-pressed="true">01 &nbsp; Edition</button><button type="button" data-look="register" aria-pressed="false">02 &nbsp; Register</button><button type="button" data-look="trace" aria-pressed="false">03 &nbsp; Trace</button></div>`

export function counterArt(days) {
  const values=days.slice(-28)
  const max=Math.max(1,...values.map(row=>row.txs))
  const points=values.map((row,i)=>`${i*240/(values.length-1||1)},${75-row.txs/max*65}`).join(' ')
  return `<div class="edition-art" aria-hidden="true"><img src="/assets/agent.svg" alt=""><i></i><img src="/assets/agent.svg" alt=""></div>
  <div class="register-art" aria-hidden="true"><i></i><i></i><i></i></div>
  <figure class="trace-art"><svg viewBox="-4 0 248 80" aria-hidden="true"><path d="M0 75H240 M0 40H240" stroke="#cfcec5" stroke-dasharray="2 4"/><polyline points="${points}" fill="none" stroke="#1c1917" stroke-width="2.4"/><circle cx="240" cy="${75-values.at(-1).txs/max*65}" r="3.5" fill="#009E66"/></svg><figcaption>x402 settlements · last ${values.length} observations</figcaption></figure>`
}
