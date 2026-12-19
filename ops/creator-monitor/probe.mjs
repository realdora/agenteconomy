import {chromium} from 'playwright-core'
import {mkdtempSync,rmSync,appendFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {setTimeout as wait} from 'node:timers/promises'
import {inspectCard,codes,verify} from './card.mjs'

const site='https://agenteconomy.to/'
const dashboard='https://dashboard.agenteconomy.to/'

async function open(browser,url) {
  const page=await browser.newPage({serviceWorkers:'block',reducedMotion:'reduce',acceptDownloads:false,
    viewport:{width:1366,height:900}})
  page.setDefaultTimeout(6000)
  const writes=[]
  await page.exposeBinding('__monitorCopy',(_,s)=>{writes.push(typeof s==='string'?s:null)})
  // Capture copy intent outside the page, without writing to the system clipboard.
  await page.addInitScript(()=>{
    const write=window.__monitorCopy
    Object.defineProperty(navigator,'clipboard',{value:Object.freeze({writeText:s=>write(s)})})
  })
  await page.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url())
    if(req.method()!=='GET'||u.origin!==new URL(url).origin||/^\/(?:_vercel|analytics|telemetry)\//.test(u.pathname))return r.abort()
    return r.fallback()
  })
  const response=await page.goto(url,{timeout:30000,waitUntil:'load'})
  verify(response?.status()===200 && page.url()===url,'unavailable')
  const trigger=page.locator('[data-updates]:visible').first()
  await trigger.waitFor()
  await trigger.click()
  // The automatic announcement may have appeared while scripts were loading.
  const panel=page.locator('#whats-new')
  if(!await panel.isVisible())await trigger.click()
  await panel.waitFor()
  const pin=panel.locator('a,button:not([data-dismiss])').first()
  verify(await pin.isVisible() && (await pin.innerText()).trim()==='Support the creator',url===site?'missing':'dashboard')
  return {page,pin,writes}
}

export async function inspect(browser,tmp){
  for(const url of [site,dashboard]){
    const {page,pin,writes}=await open(browser,url)
    const issue=url===site?'missing':'dashboard'
    verify(await pin.getAttribute('data-creator')!==null && await pin.getAttribute('href')===null,issue)
    await pin.click()
    await page.locator('#creator[open]').waitFor()
    verify(page.url()===url && page.context().pages().length===1,issue)
    verify(await inspectCard(page,writes,tmp)===11,'options')
    await page.close()
  }
  return 'ok'
}

async function once(){
  const tmp=mkdtempSync(join(tmpdir(),'ae-creator-'))
  let browser
  try {
    browser=await chromium.launch({
      executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
      chromiumSandbox:true,timeout:20000,args:['--disable-background-networking','--disable-sync','--disable-extensions'],
      env:{PATH:'/usr/bin:/bin',HOME:process.env.HOME,TMPDIR:tmp}
    })
    return await inspect(browser,tmp)
  }catch(e){return codes.includes(e.code)?e.code:'unavailable-0'}
  finally{try{await browser?.close()}finally{rmSync(tmp,{force:true,recursive:true})}}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  process.umask(0o077)
  let code=await once()
  if(code==='unavailable-0'){await wait(20000);code=await once()}
  if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,'code='+code+'\n')
  console.log(code==='ok'?'Verified 11 destinations on both website and Dashboard':'Creator check: '+code)
  if(code!=='ok')process.exitCode=1
}
