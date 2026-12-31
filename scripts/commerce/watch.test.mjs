import test from 'node:test'
import assert from 'node:assert/strict'
import {sources,parseIndex,classify} from './sources.mjs'
import {scan,health,readSource,summary} from './watch.mjs'
import {inspectFeeds} from '../../ops/monitor/core.mjs'
import {healthyFeeds} from '../../ops/monitor/fixtures/healthy-feeds.mjs'

const source=id=>sources.find(s=>s.id===id)
const base=Date.parse('2026-12-13T21:00:00Z')
const day=n=>base+n*864e5
const html=(text='AI checkout',slug='release')=>'<'+'a href="/news/'+slug+'?utm_source=abc">'+text+'</a><a href="/news/neutral">Biographies</a>'
const run=(prev,input,n)=>scan(prev,()=>input,day(n),[source('shopify')])

test('all configured sources have distinct IDs, HTTPS + an explicit parser',()=>{
  assert.equal(new Set(sources.map(s=>s.id)).size,sources.length)
  assert.equal(sources.filter(s=>s.type==='article').length,5)
  for(const s of sources) {
    assert.equal(new URL(s.url).protocol,'https:')
    assert(['html','sitemap','json','rss','article'].includes(s.type))
  }
})
test('untrusted titles do not reach the CI summary, only approved HTTPS origin links reach review',async()=>{
  const body=html('AI checkout &amp; ## SECRET')+'<a href="https://elsewhere.test/news/commerce">AI checkout</a>'+
    '<a href="https://spoof@www.shopify.com/news/more">AI checkout</a><a href="javascript:void()">AI shopping</a>'+
    '<script><a href="/news/lies">AI checkout</a></script>'
  const {state,delta}=await run({},body,0)
  assert.equal(delta.length,1)
  assert.equal(delta[0].url,'https://www.shopify.com/news/release')
  assert.equal(delta[0].kind,'baseline')
  assert(!summary(state,delta).includes('SECRET'))
  assert(!JSON.stringify(health(state)).includes('checkout'))
})
test('weekly skips, URL deduplication, correction history, and new release detection',async()=>{
  const a=await run({},html()+html(),0)
  assert.equal(a.delta.length,1)
  const b=await scan(a.state,()=>assert.fail('duplicate read'),day(0))
  assert(b.skipped)
  const c=await run(a.state,html(),7)
  assert.equal(c.skipped,false)
  assert.equal(c.delta.length,0)
  const d=await run(c.state,html('AI checkout updated')+html('Agentic commerce','new'),14)
  assert.deepEqual(d.delta.map(q=>q.kind),['revision','new'])
  assert.equal(d.delta[0].previous,a.delta[0].fingerprint)
  assert.equal(d.state.queue.length,3)
})
test('bad layouts preserve state and alert on one failed retry; empty news does not alert',async()=>{
  const a=await run({},html('Board announcement'),0)
  assert(!a.delta.length)
  const b=await run(a.state,'<p>Loading</p>',7)
  const c=await run(b.state,'<p>Loading</p>',8)
  const d=await run(c.state,html('Board announcement'),14)
  assert.equal(c.state.sources.shopify.lastSuccess,a.state.date)
  function issues(s,n) {
    const f=healthyFeeds(new Date(day(n)).toISOString())
    f.web.commerceMonitor=health(s)
    return inspectFeeds(f,{},day(n)).issues.filter(i=>i.id.startsWith('commerce.')).map(i=>i.id)
  }
  assert.deepEqual(issues(b.state,7),[])
  assert.deepEqual(issues(c.state,8),['commerce.source.shopify'])
  assert.deepEqual(issues(d.state,21),[])
  assert.deepEqual(issues(d.state,22),['commerce.watch'])
})
test('a change in a watched article body is queued without retaining article text',async()=>{
  const fixture=n=>'<main><h1>Agentic Ready</h1><p>'+n+' issuers. '+('market coverage '.repeat(22))+'</p></main>'
  const check=(state,n,t)=>scan(state,()=>fixture(n),day(t),[source('visa-ready')])
  const a=await check({},175,0)
  const b=await check(a.state,176,7)
  assert.deepEqual(a.delta,[])
  assert.equal(b.delta[0].kind,'revision')
  assert.equal(b.delta[0].previous,Object.values(a.state.sources['visa-ready'].items)[0])
  assert(!JSON.stringify(b).includes('176 issuers'))
})
test('sitemaps, RSS and editorial indexes adapt to their own schemas, with no silent truncation',()=>{
  const rows=parseIndex(source('paypal'),'<item><link>https://newsroom.paypal-corp.com/2026-12-14-test</link><title><![CDATA[Agentic commerce]]></title></item>')
  assert.equal(classify(rows[0]),'agent commerce')
  const entries=parseIndex({type:'sitemap',url:'https://www.mastercardservices.com/',path:/^\/en\/resources\//,min:1},'<loc>https://www.mastercardservices.com/en/resources/webinar/agentic-commerce</loc>')
  assert.equal(classify(entries[0]),'agent commerce')
  const adobe={...source('adobe'),min:1}
  const data=[{path:'/news/2026/12/data',title:'Data',description:'AI traffic to US retail sites'}]
  assert.equal(classify(parseIndex(adobe,JSON.stringify({data,total:1}))[0]),'AI payments')
  assert.throws(()=>parseIndex(adobe,JSON.stringify({data,total:2})),/partial/)
  assert.throws(()=>parseIndex(source('stripe-blog'),'<html>Access denied</html>'),/layout/)
})
test('redirects are restricted, response cap is enforced, no credential is forwarded',async()=>{
  await assert.rejects(readSource(source('stripe'),async()=>Response.redirect('https://other.invalid')),/redirect/)
  await assert.rejects(readSource(source('visa'),async()=>new Response('x'.repeat(2*1024*1024+1))),/size/)
  const get=async(url,options)=>{
    assert.deepEqual(Object.keys(options.headers),['User-Agent'])
    return url.includes('/es/')?new Response('ok'):Response.redirect('https://stripe.com/es/newsroom/news')
  }
  assert.equal(await readSource(source('stripe'),get),'ok')
  await assert.rejects(readSource(source('paypal'),async()=>new Response('forbidden',{status:403})),/http-403/)
})

test('existing daily state waits a week, including host jobs later on the same UTC day',async()=>{
  const past={version:1,date:'2026-12-13',sources:{},queue:[]}
  let reads=0
  for(let n=0;n<7;n++) {
    for(let i=0;i<4;i++){
      const r=await scan(past,()=>{reads++;return html()},Date.parse(past.date)+n*864e5+i*6*36e5)
      assert(r.skipped)
    }
  }
  assert.equal(reads,0)
  await assert.rejects(scan(past,()=>{},day(-1)),/clock/)
})
test('a failed index retries alone, never postponing the next full pass',async()=>{
  const list=[source('shopify'),{...source('shopify'),id:'mirror'}]
  for(const recovers of [true,false]){
    const calls=[]
    const step=(state,n)=>scan(state,s=>{
      calls.push(s.id)
      if(s.id==='mirror' && (n===0||!recovers))throw Error('http-500')
      return html()
    },day(n),list)
    const a=await step({},0)
    assert.equal(a.state.sources.shopify.lastSuccess,'2026-12-13')
    assert((await step(a.state,0)).skipped)
    const b=await step(a.state,1)
    assert.deepEqual(calls,['shopify','mirror','mirror'])
    assert.equal(health(b.state).failed.length,recovers?0:1)
    assert.equal(b.state.date,a.state.date)
    assert.equal(b.state.retriedOn,'2026-12-14')
    assert.equal(b.state.sources.shopify.lastSuccess,a.state.date)
    for(let n=1;n<7;n++)assert((await step(b.state,n)).skipped)
    const c=await step(b.state,7)
    assert.deepEqual(calls,['shopify','mirror','mirror','shopify','mirror'])
    assert.equal(c.state.retriedOn,undefined)
    assert.equal(c.state.date,'2026-12-20')
  }
})
test('thirty days of quiet six-hourly jobs require five weekly passes and no other reads',async()=>{
  let state={},reads=0,passes=0
  for(let i=0;i<120;i++) {
    const next=await scan(state,()=>{reads++;return html()},Date.parse('2026-12-13')+i*6*36e5,[source('shopify')])
    if(!next.skipped)passes++
    state=next.state
  }
  assert.equal(passes,5)
  assert.equal(reads,5)
  assert.equal(state.queue.length,1)
})

test('CI resumes the weekly schedule on Monday after a manual baseline on Thursday',async()=>{
  const ci=(prev,n)=>scan(prev,()=>html(),day(n),[source('shopify')],true)
  const first=await ci({},4)
  assert((await ci(first.state,5)).skipped)
  const monday=await ci(first.state,8)
  assert.equal(monday.state.date,'2026-12-21')
  assert((await ci(monday.state,9)).skipped)
  assert((await ci(monday.state,14)).skipped)
  assert.equal((await ci(monday.state,15)).state.date,'2026-12-28')
})

test('Mastercard public research cards stay on the publisher, same-day repair skips healthy sources',async()=>{
  const mc=source('mc-services')
  const good='/industry-insights/market-trends/agentic-commerce'
  const card=url=>'<image-overlay-card url="'+url+'" share-url="/other"><span slot="image-overlay-card--title"><span>Agentic commerce</span></span></image-overlay-card>'
  const body=card(good)+card(good+'?tracking=1')+card('https://elsewhere.test'+good)+card('/about-us')
  assert.throws(()=>parseIndex(mc,body),/layout/)
  const list=[{...mc,min:1},source('shopify')]
  const a=await scan({},s=>s.id==='shopify'?html():'error',day(4),list,true)
  const repair=async p=>scan(p,s=>{assert.equal(s.id,mc.id);return body},day(4),list,true,true)
  const b=await repair(a.state)
  assert.equal(health(b.state).failed.length,0)
  assert.equal(b.delta.length,1)
  assert.equal(b.delta[0].url,new URL(good,mc.url).href)
  assert.equal(b.delta[0].title,'Agentic commerce')
  assert((await repair(b.state)).skipped)
  assert.deepEqual(b.state.sources.shopify,a.state.sources.shopify)
})
