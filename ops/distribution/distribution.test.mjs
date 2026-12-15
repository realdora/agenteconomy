import test from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync,existsSync} from 'node:fs'
import {chartDistribution} from '../../dashboard/distribution.mjs'
import {serve,identify,classify} from './worker.mjs'
import {collect,period,render,sql} from './report.mjs'

const file='ae-activity-v-7d-daily-bars-count-light.svg'
const url='https://agenteconomy-embeds.facto-sync-worker.workers.dev/embed/'+file
const origin='https://dashboard.agenteconomy.to'
const ref='https://www.example.org/private/article?token=redacted'
const external={'sec-fetch-dest':'image',referer:ref,'user-agent':'Mozilla/5.0',cookie:'no'}
const dist=new URL('../../dashboard/dist/assets/',import.meta.url)

test('public image endpoint accepts every generated chart, not other assets',{skip:!existsSync(dist)},()=>{
  const files=readdirSync(dist).filter(f=>f.startsWith('ae-'))
  assert.ok(files.length>0)
  for(const name of files)assert.ok(identify(name),name)
})
test('real image forwarded without cookies, original URL, IP or private headers',async()=>{
  const writes=[]
  const result=await serve(new Request(url,{headers:external}),{LOADS:{writeDataPoint:p=>writes.push(p)}},async(target,opt)=>{
    assert.equal(target,origin+'/assets/'+file)
    assert.equal(opt.headers,undefined)
    assert.equal(opt.redirect,'manual')
    return new Response('<svg/>',{headers:{'content-type':'image/svg+xml','set-cookie':'no'}})
  })
  assert.equal(result.status,200)
  assert.equal(result.headers.get('set-cookie'),null)
  assert.equal(await result.text(),'<svg/>')
  assert.deepEqual(writes,[{indexes:['activity'],blobs:['activity','external','example.org'],doubles:[1]}])
})
test('analytics errors do not stop the image and failed upstream responses never count',async()=>{
  const req=new Request(url,{headers:external})
  let attempts=0
  const env={LOADS:{writeDataPoint(){attempts++;throw Error('offline')}}}
  for(const [status,type,expected] of [[200,'text/html',502],[404,'text/html',404],[302,'image/svg+xml',502],[200,'image/svg+xml',200]]){
    const r=await serve(req,env,async()=>new Response('data',{status,headers:{'content-type':type}}))
    assert.equal(r.status,expected)
  }
  assert.equal((await serve(req,env,async()=>{throw Error('offline')})).status,502)
  await serve(new Request(url,{method:'HEAD',headers:external}),env,async()=>new Response(null,{headers:{'content-type':'image/svg+xml'}}))
  assert.equal(attempts,1)
})
test('unrelated URLs, frames and invented chart combinations never go upstream',async()=>{
  for(const bad of [url+'?x=1',url.replace('/embed/','/assets/'),url.replace('activity','random'),url.replace('bars-count','line-share'),url.replace('7d','99d'),url.replace('7d','%2F')]){
    assert.equal((await serve(new Request(bad),{},()=>assert.fail())).status,404)
  }
  assert.equal((await serve(new Request(url,{method:'POST'}),{},()=>assert.fail())).status,405)
})
test('do not classify self, direct opens, known crawlers, partial and prefetched loads as external',()=>{
  for(const headers of [
    {referer:origin},{referer:'https://agenteconomy.to'},{referer:'https://agenteconomy-v4-demo.vercel.app'},
    {referer:'http://127.0.0.1'},{referer:'data:,x'},{referer:'invalid'},
    {referer:'https://a:b@domain.com'},{'sec-fetch-dest':'document'},{range:'bytes=0-8'},
    {'user-agent':'Googlebot'},{'sec-purpose':'prefetch'},{purpose:'prefetch'}
  ])assert.equal(classify(new Headers({...external,...headers})),undefined)
  assert.equal(classify(new Headers()),undefined)
  assert.equal(classify(new Headers({'sec-fetch-dest':'image'})).kind,'unknown')
})
test('all tagged chart journeys require a valid source, anchor and page',()=>{
  const events=[],win={location:new URL(origin+'/x402?personal=ignored'),
    aeTrack:(...args)=>events.push(args),document:{getElementById:()=>({querySelector:()=>({dataset:{figure:'activity'}})})}}
  const api=chartDistribution(win)
  assert.equal(api.imageURL(file),url)
  for(const source of ['fixed_embed','live_embed','snapshot_link','snapshot_native']){
    const link=api.link('activity',source)
    assert(!link.includes('personal'))
    win.location=new URL(link)
    api.arrival()
    assert.equal(events.at(-1)[1].ae_channel,source)
    win.location.hash='other';api.arrival()
    win.location=new URL(link.replace(source,'bogus'));api.arrival()
  }
  assert.equal(events.length,4)
  win.location=new URL('https://preview.vercel.app/x402')
  const preview=chartDistribution(win)
  preview.send('chart_embed','activity','copy_live')
  assert.equal(events.length,4)
  assert(preview.imageURL(file).includes('/assets/'))
  win.aeTrack=()=>{throw Error('blocked')}
  assert.doesNotThrow(()=>api.send('chart_embed','activity','copy_live'))
})
test('aggregate reader uses consistent dates and never adds users across events',async()=>{
  const range=period(7,'2026-12-14')
  assert.equal(range.startDate,'2026-12-08')
  assert.equal(new Date(range.from*1000).toISOString(),'2026-12-07T16:00:00.000Z')
  assert.throws(()=>period(7,'2026-02-31'))
  assert.match(sql(range),/SUM\(_sample_interval\)/)
  assert(sql(range).includes("AND blob3 != 'ae-qa.example.org'"))
  const calls=[]
  const result=await collect(range,async(path,body)=>{
    if(path==='/metadata')return {dimensions:['action','ae_content','ae_channel'].map(k=>({apiName:'customEvent:'+k}))}
    calls.push(body)
    return {metadata:{timeZone:'Asia/Shanghai'},rows:[{metricValues:[{value:'9'},{value:'2'}]}]}
  },async()=>({data:[{chart:'activity',category:'external',site:'example.org',loads:3},{chart:'base',category:'external',site:'example.org',loads:1},{chart:'activity',category:'unknown',site:'',loads:2}]}))
  assert.equal(result.sites,1)
  assert.equal(result.people[0][1],2)
  assert.equal(calls.filter(c=>!c.dimensions.length).length,4)
  assert.equal(result.knownLoads,4)
  assert.equal(result.unknownLoads,2)
  assert(calls[1].dimensionFilter.andGroup.expressions.at(-1).filter.inListFilter.values.includes('download'))
  assert.deepEqual(calls[4].dimensionFilter.andGroup.expressions[1].filter.inListFilter.values,['share_landing'])
  assert.deepEqual(calls[5].dimensionFilter.andGroup.expressions[1].filter.inListFilter.values,['open_dashboard'])
  assert(!calls[3].dimensionFilter.andGroup.expressions.at(-1).filter.inListFilter.values.includes('open'))
  assert(!calls[1].dimensionFilter.andGroup.expressions.at(-1).filter.inListFilter.values.includes('open'))
  assert(!calls[2].dimensionFilter.andGroup.expressions.at(-1).filter.inListFilter.values.includes('download'))
  assert.match(render(result),/来源未知/)
  const missing=await collect(range,async()=>{throw Error('no service')})
  assert.match(render(missing),/可识别的外站主机数 . 未知/)
  assert.match(render(missing),/暂无可报告人数/)
})
test('separate user counts, incomplete sources and reader-friendly channel names',async()=>{
  const range=period(28,'2026-12-14')
  const ga=async(path,body)=>{
    if(path==='/metadata')return {dimensions:[]}
    assert.deepEqual(body.dimensions.map(d=>d.name),['hostName','eventName'])
    return {metadata:{timeZone:'Asia/Shanghai'},rows:[]}
  }
  const empty=await collect(range,ga,async()=>({data:[]}))
  assert.equal(empty.sites,0)
  assert.equal(empty.landings,undefined)
  assert.match(render(empty),/GA4 缺少事件维度/)
  const text=render({...empty,landings:[[14,8]],toDashboard:[[5,3]],
    returns:[['share_landing','native','report_2026-11',14,8],['share_landing','fixed_embed','activity',2,1]]})
  assert.match(text,/月报系统分享 .*2026-11 月报/)
  assert.match(text,/固定图表 .*x402 每日活动/)
  assert.match(text,/到访的用户 . 8/)
  assert.match(text,/Dashboard 的用户 . 3/)
})
