// Tempo mainnet. The same event name can have a different signature on each emitter.
export const contract = '0x33b901018174ddabe4841042ab76ba85d4e24f25'
export const reserve = '0x4d50500000000000000000000000000000000000'
export const emitters = [contract, reserve]
export const firstBlock = 9764000n
// Block 9,764,000 has timestamp 1773723237. Its own UTC day is partial.
export const firstDay = '2026-03-18'
export const version = 'stream-and-reserve-v1'
export const utc = seconds => new Date(seconds * 1000).toISOString().slice(0, 10)

export function dualCoverage(feed) {
  const c = feed?.coverage
  if (c?.version !== version || c.chain !== 4217 || c.firstBlock !== String(firstBlock) ||
      !Number.isSafeInteger(+c.headBlock) || +c.headBlock <= Number(firstBlock) ||
      !Number.isSafeInteger(c.headTs) || c.headTs <= 0 || c.headTs > 8640000000000 ||
      c.through !== utc(c.headTs - 86400) || c.from !== firstDay || c.through < firstDay ||
      !emitters.every(a => Number.isSafeInteger(c.emitters?.[a]) && c.emitters[a] > 0) ||
      Object.keys(c.emitters).length !== 2 || c.logs !== feed.totalEvents ||
      c.logs !== c.emitters[contract] + c.emitters[reserve]) return false
  return true
}
