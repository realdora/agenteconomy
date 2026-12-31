// Static allowlist. Discovered article URLs are never fetched automatically.
// Mastercard Business Intelligence covers featured articles only. Ant International does not
// cover domestic Alipay. Do not equate either feed with all company releases.
export const sources = [
  {id:'visa', name:'Visa press releases', url:'https://usa.visa.com/about-visa/newsroom/press-releases-listing.html', type:'html', path:/^\/about-visa\/newsroom\/press-releases\.release[iI]d\.\d+\.html$/, min:5},
  {id:'paypal', name:'PayPal', url:'https://newsroom.paypal-corp.com/news?pagetemplate=rss', type:'rss', path:/^\/\d{4}-\d\d-\d\d-/, min:1},
  {id:'shopify', name:'Shopify', url:'https://www.shopify.com/news', type:'html', path:/^\/news\/(?!about-us$)[a-z\d-]+$/, min:2},
  {id:'adobe', name:'Adobe Newsroom', url:'https://news.adobe.com/assets/query-index.json', type:'json', path:/^\/news\/\d{4}\/\d\d\//, min:5},
  {id:'stripe', name:'Stripe Newsroom', url:'https://stripe.com/newsroom/news', type:'html', path:/^\/(?:[a-z-]+\/)?newsroom\/news\/[a-z\d-]+$/, min:3},
  {id:'stripe-blog', name:'Stripe Blog', url:'https://stripe.com/blog/feed.rss', type:'rss', path:/^\/blog\/[a-z\d-]+$/, min:1},
  {id:'ant', name:'Ant International', url:'https://www.ant-intl.com/en/news/', type:'html', path:/^\/en\/news\/detail\/[a-z\d-]+\/?$/, min:2},
  {id:'mc-services', name:'Mastercard Business Intelligence', url:'https://mbi.mastercardservices.com/', type:'html', path:/^\/(?:consumer-research|industry-insights|innovation-enablement|economic-insights|marketing-engagement|performance-optimization|cyber-risk)\/[a-z\d-]+\/[a-z\d-]+\/?$/, min:5},
  // Revision watch for five of the seven sources in the local editorial sample.
  {id:'visa-ready', name:'Visa Agentic Ready', url:'https://usa.visa.com/about-visa/newsroom/press-releases.releaseId.22986.html', type:'article', topic:/agentic ready/i},
  {id:'visa-bill', name:'Visa B2B pilot', url:'https://corporate.visa.com/en/sites/visa-perspectives/newsroom/visa-bill-billtrust-launch-pilot.html', type:'article', topic:/billtrust/i},
  {id:'visa-first', name:'Visa pilot', url:'https://usa.visa.com/about-visa/newsroom/press-releases.releaseld.21961.html', type:'article', topic:/ai transactions/i},
  {id:'shopify-bfcm', name:'Shopify BFCM', url:'https://www.shopify.com/news/bfcm-data-2026', type:'article', topic:/black friday/i},
  {id:'adobe-cyber', name:'Adobe Cyber Monday', url:'https://news.adobe.com/news/2026/12/us-cyber-monday-hits-record', type:'article', topic:/cyber monday/i},
]

const entities = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',rsquo:'’',ndash:'–',mdash:'—'}
function clean(s='') {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]*>/g,' ')
    .replace(/&([a-z]+|#\d+|#x[\da-f]+);/gi,(_,code)=>{
      if (code[0]!=='#') return Object.hasOwn(entities,code) ? entities[code] : ' '
      const n=code[1]==='x'?parseInt(code.slice(2),16):Number(code.slice(1))
      return n>0&&n<=0x10ffff ? String.fromCodePoint(n) : ' '
    }).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\s]+/gu,' ').trim()
}

export function parseIndex(source,body) {
  const entries=new Map()
  function add(raw,title='',detail='') {
    if(!raw || raw.length>700)return
    let url
    try { url=new URL(clean(raw),source.url) } catch {return}
    if (url.origin!==new URL(source.url).origin || url.username || url.password || !source.path.test(url.pathname)) return
    url.search=url.hash=''
    if(source.id==='stripe')url.pathname=url.pathname.replace(/^\/[a-z-]+\/newsroom\//,'/newsroom/')
    const slug=url.pathname.split('/').filter(Boolean).at(-1).replaceAll('-',' ')
    const label=clean(title).slice(0,240)
    const previous=entries.get(url.href)
    if (!previous || label.length>previous.title.length)
      entries.set(url.href,{url:url.href,title:label||slug,detail:clean(detail).slice(0,500)})
  }
  if(source.type==='json') {
    const {data,total}=JSON.parse(body)
    if(!Array.isArray(data)||data.length<total) throw Error('partial-index')
    for(const row of data)add(row.path,row.title,row.description)
  } else if(source.type==='html') {
    const html=body.replace(/<(script|style|svg)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
    if(source.id==='mc-services'){
      for(const [,attrs,body] of html.matchAll(/<image-overlay-card\b([^>]*)>([\s\S]*?)<\/image-overlay-card>/gi)){
        const url=attrs.match(/\surl=["']([^"']+)["']/i)?.[1]
        const title=body.match(/<span\s+slot=["']image-overlay-card--title["']\s*>([\s\S]*?)<\/span>/i)?.[1]
        if(title)add(url,title)
      }
    } else for(const [,url,label] of html.matchAll(/<a\b[^>]*?\shref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi))add(url,label)
  } else if(source.type==='sitemap') {
    for(const [,url] of body.matchAll(/<loc>([^<]+)<\/loc>/gi))add(url)
  } else if(source.type==='rss') {
    for(const [,item] of body.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi))
      add(item.match(/<link>([\s\S]*?)<\/link>/i)?.[1],item.match(/<title>([\s\S]*?)<\/title>/i)?.[1],item.match(/<description>([\s\S]*?)<\/description>/i)?.[1])
  } else throw Error('unsupported')
  if(entries.size<source.min)throw Error('layout')
  return [...entries.values()]
}

export function articleText(source,body) {
  const main=body.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? body
  const text=[...main.matchAll(/<(p|h[12]|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(m=>clean(m[2])).join('\n')
  if(text.length<240 || !source.topic.test(text)) throw Error('layout')
  return text
}

const keywords=[
  ['agent commerce',/\b(?:agentic (?:commerce|pay(?:ments?)?|ready|checkout|shopping|purchas\w*|transactions?|retail|edge)|agent pay|intelligent commerce|agent payments?|agent ready|agenticpay|agent based commerce|universal commerce protocol|trusted agent protocol|ap2|ucp)\b/i],
  ['AI payments',/\b(?:AI|agents?|assistant|chatgpt|gemini|copilot|claude)\b.{0,60}\b(?:pay(?:ments?)?|shopping|purchases?|checkout|transactions?|commerce|orders?|retail|referrals?)\b|\b(?:payments?|commerce|shopping|checkout|transactions?)\b.{0,45}\b(?:ai|agents?|chatgpt|gemini|claude)\b/i],
  ['retail period',/\b(?:bfcm|black friday|cyber monday|holiday shopping)\b/i],
]
export function classify({url,title,detail}) {
  const words=[title,detail,new URL(url).pathname.replace(/[-_/]+/g,' ')].join(' • ')
  return keywords.find(([,pattern])=>pattern.test(words))?.[0]
}
