import fs from 'node:fs'
import assert from 'node:assert/strict'
// Run after both builds. Browser traffic stays inside Playwright even on production hostnames.
import {chromium,webkit} from '@playwright/test'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const webRoot=fileURLToPath(new URL('../',import.meta.url))
const dashRoot=resolve(process.env.AE_DASH_ROOT||resolve(webRoot,'../dash'))
const {serve}=await import(pathToFileURL(resolve(dashRoot,'ops/distribution/worker.mjs')).href)
const output=process.env.AE_QA_OUT
const fixture=process.env.AE_TEST_REPORT_PNG||resolve(webRoot,'public/edition/olas.png')
const web='https://agenteconomy.to',dashboard='https://dashboard.agenteconomy.to',external='https://weekly.example.org'
const image='https://agenteconomy-embeds.facto-sync-worker.workers.dev'
const read=file=>fs.readFileSync(file)
const report=web+'/reports/2026-11'
const user=process.argv[2]||'chromium',mobile=user==='webkit'
assert(['chromium','webkit'].includes(user))
const b=await (mobile?webkit:chromium).launch(mobile?{}:{
  executablePath:process.env.AE_CHROME_BIN,
  args:['--disable-background-networking'],
  chromiumSandbox:process.platform==='darwin',
})
const p=await b.newPage({userAgent:mobile?'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1':'Mozilla/5.0 AppleWebKit/537.36 Chrome/140 Safari/537.36',viewport:mobile?{width:375,height:812}:{width:1400,height:940},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block',reducedMotion:'reduce'})
p.setDefaultTimeout(5600)
let externalPage='',store=[],failures=[],stage='setup'
p.on('pageerror',e=>failures.push(e.message.slice(0,100)))
await p.context().route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url()),path=decodeURIComponent(u.pathname)
  if(['blob:','data:'].includes(u.protocol))return r.continue()
  if(req.method()!=='GET'||path.includes('..'))return r.abort()
  if(u.origin===image){
    const res=await serve(new Request(req.url(),{headers:await req.allHeaders()}),{LOADS:{writeDataPoint:point=>store.push(point)}},async dest=>{
      assert(dest.startsWith(dashboard+'/assets/ae-'))
      return new Response(read(dashRoot+'/dashboard/dist'+new URL(dest).pathname),{headers:{'content-type':'image/svg+xml'}})
    })
    return r.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())})
  }
  if(u.origin===external)return r.fulfill({contentType:'text/html',body:'<!doctype html><main>'+externalPage+'</main>'})
  if(u.origin==='https://www.googletagmanager.com')return r.fulfill({contentType:'application/javascript',body:'/* offline */'})
  if(![web,dashboard].includes(u.origin)||u.searchParams.has('_rsc')||path.startsWith('/_vercel'))return r.abort()
  if(path==='/reports/2026-11/share/1.png')return r.fulfill({contentType:'image/png',body:read(fixture)})
  const doc=req.resourceType()==='document'
  const f=u.origin===dashboard?dashRoot+'/dashboard/dist'+(doc?(path==='/'?'/index':path)+'.html':path):
      doc?webRoot+'/.next/server/app'+path+'.html':path.startsWith('/_next/')?webRoot+'/.next/'+path.slice(7):webRoot+'/public'+path
  if(!fs.existsSync(f)){if(['script','stylesheet','document'].includes(req.resourceType()))failures.push(path);return r.abort()}
  await r.fulfill({path:f})
})
await p.addInitScript(()=>{
  localStorage.setItem('ae_updates','edition-chatgpt-20270101')
  window.qa={copy:'',native:[],failed:false}
  const guard=()=>{if(window.qa.failed)throw new DOMException('cancel','AbortError')}
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{guard();window.qa.copy=t},write:async()=>{guard();window.qa.image=true}}})
  Object.defineProperty(navigator,'canShare',{value:()=>true})
  Object.defineProperty(navigator,'share',{value:async obj=>{guard();window.qa.native.push(obj.url)}})
  if(!window.ClipboardItem)window.ClipboardItem=class {}
  addEventListener('click',e=>{if(e.target.closest?.('a'))e.preventDefault()},true)
})
const get=()=>p.evaluate(()=>(window.dataLayer||[]).filter(a=>a[0]==='event').map(a=>[a[1],a[2].action,a[2].ae_content,a[2].ae_channel]))
const click=sel=>p.locator(sel).first().click()
const copy=()=>p.evaluate(()=>window.qa.copy)
async function visit(url){
 const r=await p.goto(url,{waitUntil:'load'}); assert.equal(r.status(),200)
 await p.evaluate(()=>document.fonts.ready)
 if(url.startsWith(web))await p.waitForFunction(()=>window.gtag)
}
async function checkRelease(){
 const entries=p.locator('#whats-new .news-entries > *')
 assert(await entries.first().evaluate(e=>e.classList.contains('support-pin')))
 assert.equal(await entries.nth(1).getAttribute('href'),'https://chatgpt.com/plugins/plugin_asdk_app_6b2720c67d588191aafff10bfaa31178')
 assert((await entries.filter({hasText:'Share a chart with its source'}).getAttribute('href')).endsWith('/x402#activity'))
 assert.equal(await p.locator('#whats-new').getAttribute('data-version'),'edition-chatgpt-20270101')
}
const expectAction=async(name,action,item)=>{const a=(await get()).at(-1);assert.deepEqual(a?.slice(0,3),[name,action,item])}
try{
 if(!process.argv[3]||process.argv[3]==='dashboard'){
 stage='dashboard'
 await visit(dashboard+'/x402')
 await checkRelease()
 await click('.reuse')
 const code=p.locator('#reuse textarea')
 await p.locator('#reuse img').evaluate(i=>i.decode())
 assert.equal(store.length,0)
 await click('#reuse [data-copy-text]')
 await expectAction('chart_embed','copy_live','activity')
 const live=await copy()
 assert(live.includes(image+'/embed/ae-')&&live.includes('utm_source=live_embed'))
 await click('[data-kind=fixed]');await click('#reuse [data-copy-text]')
 await expectAction('chart_embed','copy_fixed','activity')
 const fixed=await copy();assert(fixed.includes('data:image/svg+xml;base64')&&fixed.includes('utm_source=fixed_embed'))
 await click('#reuse [data-vector]');await expectAction('chart_embed','download_svg','activity')
 await click('[data-kind=cite]'); await click('#reuse [data-copy-text]')
 assert((await copy()).includes(dashboard+'/x402#activity'))
 await expectAction('citation_copy','copy_citation','activity')
 await p.keyboard.press('Escape')
 stage='snapshots'
 await click('.capture');await p.locator('#snapshot').waitFor({state:'visible'})
 await expectAction('chart_snapshot','open','activity')
 if(output)await p.screenshot({path:resolve(output,user+'-snapshot.png')})
 assert(await p.locator('#snapshot').evaluate(e=>e.scrollWidth<=e.clientWidth))
 if(mobile){
   const widths=await p.locator('#snapshot .action-row button').evaluateAll(nodes=>nodes.map(b=>b.offsetWidth))
   assert.equal(new Set(widths).size,1)
 }
 await click('#snapshot [data-copy]');await expectAction('chart_snapshot','copy_image','activity')
 await click('#snapshot [data-save]');await expectAction('chart_snapshot','download_png','activity')
 await click('#snapshot [data-source-link]');await expectAction('chart_snapshot','copy_link','activity')
 const copied=await copy()
 await click('#snapshot [data-share]');await expectAction('chart_snapshot','native','activity')
 const native=await p.evaluate(()=>window.qa.native[0])
 const before=await get()
 await p.evaluate(()=>window.qa.failed=true)
 await click('#snapshot [data-share]');await click('#snapshot [data-copy]');await click('#snapshot [data-source-link]')
 assert.deepEqual(await get(),before)
 await p.evaluate(()=>localStorage.setItem('ae.analytics.disabled','1'))
 await click('#snapshot [data-save]')
 assert.deepEqual(await get(),before)
 await p.evaluate(()=>localStorage.removeItem('ae.analytics.disabled'))
 for(const [url,channel] of [[copied,'snapshot_link'],[native,'snapshot_native']]){
    await visit(url)
    assert.deepEqual(await get(),[['share_landing','chart','activity',channel]])
 }
 stage='cross-domain'
 for(const [markup,channel] of [[live,'live_embed'],[fixed,'fixed_embed']]){
    externalPage=markup
    await visit(external+'/story?private=ignored')
    await p.locator('img').evaluate(i=>i.decode())
    assert.equal(store.length,1)
    assert.deepEqual(store[0].blobs,['activity','external','weekly.example.org'])
    const href=await p.locator('a').getAttribute('href')
    await visit(href)
    assert.deepEqual(await get(),[['share_landing','chart','activity',channel]])
 }
 console.log('Dashboard, external article, attributed arrivals passed',store.length)
 }
 if(!process.argv[3]||process.argv[3]==='web'){
 stage='report'
 await visit(report)
 await checkRelease()
 await click('.share-report')
 await expectAction('report_share','open','report_2026-11')
 const modal=p.locator('.share-sheet')
 await p.waitForFunction(()=>document.querySelector('.share-sheet img')?.naturalWidth>0)
 await click('.copy-link');await expectAction('report_share','copy_link','report_2026-11')
 const link=await copy();assert(link.includes('utm_source=copy'))
 const postAction=await modal.getAttribute('data-insight')===null?'Copy post':'Copy post + link'
 await modal.getByRole('button',{name:postAction,exact:true}).click()
 assert((await copy()).endsWith('utm_content=2026-11')&&(await copy()).includes('utm_source=post'))
 await modal.getByText('Save image',{exact:true}).click()
 await expectAction('report_share','download','report_2026-11')
 for(const [selector,channel] of [['twitter.com','x'],['linkedin.com','linkedin']]){
   const a=modal.locator('a[href*="'+selector+'"]')
   const dest=new URL(await a.getAttribute('href')).searchParams.get('url')
   assert.equal(new URL(dest).searchParams.get('utm_source'),channel)
   await a.click()
   await expectAction('report_share',channel+'_intent','report_2026-11')
 }
 await modal.getByText('More options…').click()
 await expectAction('report_share','native','report_2026-11')
 assert((await p.evaluate(()=>window.qa.native[0])).includes('utm_source=native'))
 const prev=await get()
 await p.evaluate(()=>window.qa.failed=true);await modal.getByText('More options…').click();await click('.copy-link')
 assert.deepEqual(await get(),prev)
 assert.equal(await modal.locator('textarea').inputValue(),link)
 if(output)await p.screenshot({path:resolve(output,user+'-fallback.png')})
 await p.keyboard.press('Escape')
 await p.evaluate(()=>window.qa.failed=false)
 await click('.copy-citation')
 await expectAction('citation_copy','copy_citation','report_2026-11')
 stage='report attribution'
 await visit(link)
 await p.waitForFunction(()=>window.dataLayer.some(a=>a[1]==='share_landing'))
 assert.deepEqual(await get(),[['share_landing','report','report_2026-11','copy']])
 await click('a[href^="https://dashboard.agenteconomy.to"]:visible')
 assert.equal((await get()).filter(a=>a[0]==='open_dashboard'&&a[3]==='copy'&&a[2]==='report_2026-11').length,1)
 stage='citation paths'
 for(const path of ['learn/how-x402-works','research/who-checked-out']){
   await visit(web+'/'+path)
   await click('.copy-citation')
   await expectAction('citation_copy','copy_citation',path.replace('/','_'))
   assert(!(await copy()).includes('utm_'))
 }
 console.log('Report and dashboard attribution, Learn and Research citations passed')
 }
 assert.deepEqual(failures,[])
 console.log(user,'OK')
}catch(e){
 console.log('Failed at',stage,e.name,e.message.slice(0,360),e.stack?.match(/distribution-browser.mjs:\d+/g),failures.slice(0,5),(await get()).slice(-3))
 if(output)await p.screenshot({path:resolve(output,user+'-failure.png')}).catch(()=>{})
 process.exitCode=1
}finally{await b.close()}
