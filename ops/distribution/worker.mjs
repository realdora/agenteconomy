// A separate read-only image origin. No dependency on the collection or alert workers.
const charts = {
  activity: ['7d','30d','60d'], 'acp-v2': ['7d','28d'],
  'acp-legacy': ['7d','30d','60d','90d'], erc8004: ['7d','30d','60d','90d'],
  tempo: ['7d','30d','60d','90d'], base: ['7d','30d','60d','90d'],
  inference: ['7d','30d'], masumi: ['8w','26w'], olas: ['8w','26w'],
  facilitators: ['all'], 'x402-monthly': ['6m','all'], standards: ['8w','16w','all'],
}
export function identify(file) {
  const match = /^ae-([a-z0-9-]+)-([a-z0-9]+)-([a-z0-9]+)-(native|daily|weekly|monthly)-(bars|line)-(count|share)-(light|dark)\.svg$/.exec(file)
  if (!match) return
  const [,id,metric,range,unit,style,scale] = match
  if (!Object.hasOwn(charts,id) || !charts[id].includes(range)) return
  const fields = id==='standards' ? ['acp','ap2','mpp','ucp','x402'] : id==='x402-monthly' ? ['v','v2'] : ['v']
  if (!fields.includes(metric)) return
  if ((unit==='native') !== ['masumi','olas','facilitators','x402-monthly','standards'].includes(id)) return
  if (id==='facilitators' ? style!=='bars' : scale!=='count') return
  return id
}

export function classify(headers) {
  const dest=headers.get('sec-fetch-dest')
  if (dest && dest!=='image') return
  if (headers.get('range') || /prefetch|prerender/i.test([headers.get('purpose'),headers.get('sec-purpose')].join(' '))) return
  if (/bot|crawl|spider|preview|scrapy|curl|wget|headless|slurp|facebookexternalhit|googleimageproxy|linkexpander/i.test(headers.get('user-agent')||'')) return
  const ref = headers.get('referer')
  if (!ref) return dest==='image' ? {kind:'unknown',site:''} : undefined
  let url
  try { url = new URL(ref) } catch { return }
  const host=url.hostname.toLowerCase().replace(/\.$/,'')
  if (!['http:','https:'].includes(url.protocol) || url.username || url.password ||
      host.length>200 || !/^(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,63}$/.test(host) ||
      /(^|\.)(agenteconomy\.to|localhost|test|invalid|local|internal|example)$/.test(host) ||
      /^agenteconomy-(?:v4|dash-v2).*\.vercel\.app$/.test(host) ||
      host==='agenteconomy-embeds.facto-sync-worker.workers.dev') return
  return {kind:'external',site:host.replace(/^www\./,'')}
}

const assetOrigin='https://dashboard.agenteconomy.to/assets/'
const fail=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}})
export async function serve(request,env,read=fetch) {
  const {pathname,search}=new URL(request.url)
  const file=pathname.slice('/embed/'.length)
  const item=identify(file)
  if (!pathname.startsWith('/embed/') || search || !item) return fail(404)
  if (!['HEAD','GET'].includes(request.method)) return fail(405)
  // Never forward cookies, user headers, search strings or redirects.
  let response
  try {
    response=await read(assetOrigin+file,{method:request.method,redirect:'manual',signal:AbortSignal.timeout(6000)})
  } catch { return fail(502) }
  if(response.status!==200 || !/^image\/svg\+xml(?:;|$)/i.test(response.headers.get('content-type')||'')) {
    await response.body?.cancel()
    return fail(response.status===404?404:502)
  }
  if (request.method==='GET') {
    const source=classify(request.headers)
    if(source) {
      // Only a chart, category and publisher hostname. Never persist full
      // referrers, user agents, IPs, cookies or unique per-reader values.
      try { env.LOADS.writeDataPoint({indexes:[item],blobs:[item,source.kind,source.site],doubles:[1]}) }
      catch { /* Do not break an existing publication if analytics is unavailable. */ }
    }
  }
  return new Response(request.method==='HEAD'?null:response.body,{headers:{
    'Content-Type':'image/svg+xml; charset=utf-8','Cache-Control':'private, max-age=300',
    'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; sandbox",
    'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'cross-origin',
    'Access-Control-Allow-Origin':'*','X-Robots-Tag':'noindex',
  }})
}
export default {fetch(request,env){return serve(request,env)}}
