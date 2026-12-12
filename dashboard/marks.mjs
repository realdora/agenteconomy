const marks = {
  x402:'x402.png', olas:'olas.png', 'virtuals-acp':'virtuals.png',
  'tempo-mpp':'tempo.svg', 'base-agentic':'base-agentic.svg',
  'erc-8004':'identity.svg', masumi:'masumi.svg'
}
export function protocolMark(slug) {
  if (!marks[slug]) return ''
  return `<img class="protocol-mark mark-${slug}" src="/assets/${marks[slug]}" width="32" height="32" alt="">`
}
