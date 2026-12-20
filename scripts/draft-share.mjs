// Offline only. Pass the frozen catalog and reviewed disclosures from one build.
// node scripts/draft-share.mjs monthly-reports.json commerce-disclosures.json [YYYY-MM] [output-directory]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
import { cardFeature, shortlist } from '../lib/report-insight.ts'

const load = path => JSON.parse(readFileSync(path, 'utf8'))
const pins = load(new URL('../content/report-spotlights.json', import.meta.url))
const clean = value => String(value ?? '').replace(/\s+/g,' ').trim()

// Keep evidence and qualifiers with the number. If a candidate cannot fit on
// the card without losing meaning, send it for review alongside a two-column draft.
function display(candidate, pin) {
  if (!candidate) return
  const {company, date, label, value, title, url} = candidate
  if (pin && pin.url === url && pin.date === date && pin.value === value && pin.company === company) return pin
  const text = clean(label)
  const detail = clean(candidate.scope)
  const context = clean(title || candidate.fact)
  if (text.length > 27 || value.length > 10 || company.length > 18 || detail.length > 29 ||
      (detail && (company + detail).length > 21) || !context.includes(value)) return
  return { date, label:text, value, scope:[company, detail].filter(Boolean).join(' · '),
    context:context + (/[.!?]$/.test(context) ? '' : '.') }
}

export function prepareDraft(catalog, disclosures, month) {
  const edition = catalog.reports[month]?.revisions.at(-1)
  if (!edition || edition.month !== month || !/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) throw Error('Missing or invalid edition')
  const { revision, source } = edition
  const pin = pins[month + ':' + revision]
  const used = new Set(Object.entries(pins).filter(([id]) => id.slice(0,7) < month).map(([,s]) => s.url))
  const candidates = shortlist(edition, disclosures).filter(d => !used.has(d.url))
  const candidate = candidates[0]
  const spotlight = display(candidate, pin?.sourceCommit === source.commit ? pin : undefined)
  // Reconcile the comparison against the referenced prior revision, even if a
  // newer correction now exists. Do not compare with a rolling feed.
  const matches = edition.metrics.filter(m => ['x402Txs','ercRegistrations'].includes(m.id)).every(m => {
    const c = m.comparison
    const prior = c && catalog.reports[c.month]?.revisions.find(r => r.revision === c.revision)
    const previous = prior?.metrics.find(p => p.id === m.id)
    return previous && previous.value === c.value && previous.comparisonKey === c.comparisonKey && previous.unit === m.unit
  })
  const feature = matches ? cardFeature(edition, spotlight) : null
  const name = new Date(month + '-01').toLocaleDateString('en-US', {month:'long',year:'numeric',timeZone:'UTC'})
  const title = 'State of the Agent Economy — ' + name
  const post = feature && [title, [feature.facts,feature.context].filter(Boolean).join(' ')].join('\n')
  return {
    month, revision, sourceCommit:source.commit, editorialReviewRequired:true,
    insight:feature?.statement ?? null, post, included:Boolean(feature && spotlight),
    candidate:candidate ?? null, alternatives:candidates.slice(1,3).map(d => d.title),
    card:feature && { month, name, feature, highlights:feature.metrics },
  }
}

async function render(draft, dir) {
  mkdirSync(dir, {recursive:true})
  const {card, ...review} = draft
  writeFileSync(join(dir,'review.json'), JSON.stringify(review))
  if (!card) return
  // Compile only the existing TSX artwork, without a Next build or a network request.
  const require = createRequire(import.meta.url)
  const { execFileSync } = await import('node:child_process')
  const { fileURLToPath } = await import('node:url')
  const root = fileURLToPath(new URL('../',import.meta.url))
  execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '--noCheck', '--target','es2022',
    '--module','commonjs','--resolveJsonModule','--esModuleInterop','--jsx','react-jsx',
    '--outDir','.next/share-render','components/reports/ShareImage.tsx'], {cwd:root})
  const { ShareImage } = require('../.next/share-render/ShareImage.js')
  const { ImageResponse } = require('next/og')
  const fonts = [['Geist','Geist-640'],['Mono','GeistMono-430'],['Denton','Denton-Regular']].map(([name,file]) =>
    ({ name, data:readFileSync(join(root,'app/og.png',file+'.ttf')) }))
  const image = new ImageResponse(ShareImage(card), {width:1200,height:630,fonts})
  writeFileSync(join(dir,'card.png'), new Uint8Array(await image.arrayBuffer()))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [reports, library, month, dir] = process.argv.slice(2)
  if (!reports || !library || (dir && !month)) throw Error('Supply reports, disclosures and optionally a month and output directory')
  const catalog = load(reports), disclosures = load(library)
  const months = month ? [month] : Object.keys(catalog.reports).filter(m => m >= '2026-06').sort()
  for (const key of months) {
    const draft = prepareDraft(catalog, disclosures, key)
    if (dir) await render(draft, dir)
    else console.log(JSON.stringify(draft))
  }
}
