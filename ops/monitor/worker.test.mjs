import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { healthyFeeds } from './fixtures/healthy-feeds.mjs'
let code=fs.readFileSync(new URL('./worker.mjs',import.meta.url),'utf8')
code=code.replace("import { DurableObject } from 'cloudflare:workers'",'class DurableObject { constructor(ctx,env){this.ctx=ctx;this.env=env} }')
for(const name of ['core','mini','dune-receipts','schedule-guard','bazaar-publication'])code=code.replace(`'./${name}.mjs'`,JSON.stringify(new URL(`./${name}.mjs`,import.meta.url).href))
const {default:worker,MonitorState}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
test('Mini key can only submit reports; ingest is quiet, replay cannot freshen heartbeat, preview is read-only',async t=>{
 const original=globalThis.fetch;let network=0;globalThis.fetch=async()=>{network++;throw Error('No external calls expected')};t.after(()=>{globalThis.fetch=original})
 const memory=new Map(),ctx={storage:{get:async k=>structuredClone(memory.get(k)),put:async(k,v)=>{memory.set(k,structuredClone(v))}},blockConcurrencyWhile:f=>f()}
 const env={MINI_MONITOR_TOKEN:'mini-key',MONITOR_TOKEN:'admin-key',MINI_MONITOR_ENABLED:'true'}
 const object=new MonitorState(ctx,env);env.MONITOR={idFromName:()=>1,get:()=>object}
 const req=(route,key,body)=>new Request('https://worker'+route,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+key},...(body?{body:JSON.stringify(body)}:{})})
 for(const p of ['/status','/mini-check','/daily','/test','/event','/dune-receipts/status','/dune-receipts/claim'])assert.equal((await worker.fetch(req(p,'mini-key',p==='/status'||p==='/mini-check'?null:{}),env)).status,401)
 const payload={version:1,sentAt:new Date().toISOString(),diskFreeGiB:90,tempo:{status:'missing',lastSuccessAt:null,through:null},archive:{status:'missing',lastSuccessDate:null},backup:{status:'missing',lastUploadDate:null,archiveThrough:null,lastRestoredAt:null}}
 assert.equal((await worker.fetch(req('/mini','admin-key',payload),env)).status,401)
 assert.equal((await worker.fetch(req('/mini','mini-key',{...payload,secret:'forbidden'}),env)).status,400)
 const day=n=>new Date(Date.now()-n*86400000).toISOString().slice(0,10)
 payload.archive={status:'healthy',lastSuccessDate:day(2),contents:{updated:day(3),through:day(4),repeated:true,extensions:false}}
 const unsafe=structuredClone(payload)
 unsafe.archive.contents.executionId='must stay on Mini'
 assert.equal((await worker.fetch(req('/mini','mini-key',unsafe),env)).status,400)
 const accepted=await(await worker.fetch(req('/mini','mini-key',payload),env)).json();assert.equal(accepted.accepted,true)
 const snapshot=structuredClone(memory.get('state'))
 const replay=await(await worker.fetch(req('/mini','mini-key',payload),env)).json();assert.equal(replay.skipped,'duplicate/older report');assert.deepEqual(memory.get('state'),snapshot)
 const preview=await(await worker.fetch(req('/mini-check','admin-key'),env)).json();assert(preview.issues.some(i=>i.id==='mini.archive'));assert.deepEqual(memory.get('state'),snapshot)
 assert(preview.issues.some(i=>i.id==='mini.archiveRepeat'))
 assert(preview.issues.some(i=>i.id==='mini.archiveExtensions'))
 assert.equal(network,0);assert(!memory.get('state').lastMail)
})

test('successful jobs with bad data still generate email; repeats dedupe; corrected data records individual resolutions',async t=>{
 const originalFetch=globalThis.fetch, originalNow=Date.now
 const fixture=healthyFeeds(),data=fixture.canonical
 const instant=Date.parse(data.meta.queries.x402Daily.executedAt)+4*3600000
 Date.now=()=>instant
 t.after(()=>{globalThis.fetch=originalFetch;Date.now=originalNow})
 const iso=new Date(instant).toISOString()
 for(const q of Object.values(data.meta.queries))q.executedAt=iso
 // Complete day remains yesterday; only the execution age changes for this test.
 const latest=[...data.x402.daily].sort((a,b)=>a.day.localeCompare(b.day)).at(-1)
 const web=fixture.web
 for(const key of ['agentTokens','x402Services','agentSupply','virtuals','devAdoption','masumi','solanaAgents','standardsAdoption','inferenceDemand','x402TokenSplit'])web[key]={...(web[key]||{}),asOf:iso}
 const registry=`[Network.BASE]: [${data.x402.coverage.coinbaseBaseAddresses.map(a=>`{ address: '${a}' , tokens: [] }`).join(',')}], [Network.SOLANA]: []`
 let broken=true,webPublished;const sent=[]
 const rawScans=[]
 globalThis.fetch=async(url,options)=>{
  if(String(url)==='https://api.resend.com/emails'){sent.push(JSON.parse(options.body));return Response.json({id:'test-mail-'+sent.length})}
  if(String(url)==='https://facilitator.payai.network/supported')return Response.json(fixture.payaiSupported)
  if(String(url).includes('coinbase.ts'))return new Response(registry)
  if(String(url).includes('/stats/'))return new Response(`<p>recorded ${latest.txs} transactions on ${latest.day}, the latest complete UTC day</p>`)
  if(String(url).includes('coverage-extensions'))return Response.json(fixture.extensions)
  if(String(url).includes('web-sources')){
   const raw=new URL(url).hostname==='raw.githubusercontent.com'
   if(raw && new URL(url).search)rawScans.push(new URL(url).searchParams.get('run'))
   return Response.json(raw?web:webPublished??web)
  }
  if(String(url).includes('tempo-data'))return Response.json(fixture.tempo)
  const current=structuredClone(data);if(broken)delete current.x402.coverage
  return Response.json(current)
 }
 const events=Object.fromEntries(['Update Dune Data','Update Tempo Data','Update Web Sources','Update Dashboard'].map((name,i)=>[name,{id:i+1,conclusion:'success',at:iso}]))
 const memory=new Map([['state',{events}]])
 const ctx={storage:{get:async k=>structuredClone(memory.get(k)),put:async(k,v)=>memory.set(k,structuredClone(v))},blockConcurrencyWhile:f=>f()}
 const env={MONITOR_TOKEN:'admin-key',EMAIL_ENABLED:'true',RESEND_API_KEY:'test-only',ALERT_TO:'test@example.invalid',ALERT_FROM:'test@example.invalid'}
 const object=new MonitorState(ctx,env);env.MONITOR={idFromName:()=>1,get:()=>object}
 const daily=()=>worker.fetch(new Request('https://worker/daily',{method:'POST',headers:{Authorization:'Bearer admin-key'}}),env)
 const first=await(await daily()).json()
 assert.ok(first.issues.some(i=>i.id==='contract.x402Coverage'));assert.equal(sent.length,1)
 assert.match(sent[0].subject,/数据监控发现异常/);assert.match(sent[0].text,/覆盖|未覆盖/)
 await daily();assert.equal(sent.length,1)
 broken=false
 // Restoring coverage must not hide the real holds that caused the Oct 27
 // incident. Only healthy inputs may generate a recovery notification.
 data.meta.queries.x402Daily.refreshHold='cancelled by execution cap 15 after 15.34 credits'
 data.meta.queries.x402Chains.refreshHold='shared daily credit reservation exhausted'
 const held=await(await daily()).json()
 assert.deepEqual(held.issues.map(i=>i.id).sort(),['hold.x402Chains','hold.x402Daily'])
 assert.equal(sent.length,2);assert.match(sent[1].subject,/数据监控发现异常/)
 await daily();assert.equal(sent.length,2)
 delete data.meta.queries.x402Daily.refreshHold
 delete data.meta.queries.x402Chains.refreshHold
 const restored=await(await daily()).json()
 assert.deepEqual(restored.issues,[]);assert.equal(sent.length,2)
 assert.deepEqual(memory.get('state').notifiedIds,[])
 assert(memory.get('state').recentResolutions.some(r=>r.id==='hold.x402Daily'))
 assert.equal(memory.get('state').notificationPolicy,'2026-12-30-bazaar-independent')
 assert.equal(memory.get('state').monitorVersion,'2026-12-12-quality-v4')
 // A healthy data file alone cannot prove that today's requested job completed.
 env.DUNE_RECOVERY='primary'
 memory.set('guard',{day:iso.slice(0,10),at:new Date(instant-3600000).toISOString(),mode:'primary',status:'sent',runId:1234})
 const lost=await(await daily()).json()
 assert.deepEqual(lost.issues.map(i=>i.id),['recovery.unconfirmed'])
 assert.equal(sent.length,3)
 assert.match(sent[2].text,/对应的成功回执/)
 await daily()
 assert.equal(sent.length,3)
 const callback=await worker.fetch(new Request('https://worker/event',{
   method:'POST',headers:{Authorization:'Bearer admin-key'},
   body:JSON.stringify({name:'Update Dune Data',id:1234,completedAt:iso,conclusion:'success'})
 }),env)
 assert.deepEqual((await callback.json()).issues,[])
 assert.equal(sent.length,3)
 assert.equal(memory.get('state').recentResolutions.at(-1).id,'recovery.unconfirmed')
 await daily()
 assert.equal(sent.length,3)
 // Replay one legacy ACP outage through the actual Worker and mock provider.
 env.DUNE_RECOVERY='off'
 web.staleSections=['virtuals']
 web.virtuals.launchedAsOf=iso
 web.virtuals.acpAsOf=iso
 web.virtuals.staleParts=['registrations','aggregates']
 web.virtuals.aggregates={asOf:iso}
 const old=new Date(instant-80*3600000).toISOString()
 await daily()
 assert.equal(sent.length,4)
 web.virtuals.acpAsOf=old
 await daily()
 web.virtuals.aggregates.asOf=old
 const stale=await(await daily()).json()
 assert.deepEqual(stale.issues.map(i=>i.id).sort(),['fallback.virtuals','web.virtualsAggregates','web.virtualsRegistrations'])
 assert.equal(sent.length,4)
 web.virtuals.staleParts.push('launches')
 Object.assign(web.virtuals,{launchedAgents:60493,launchProblem:'unavailable',launchFailedScans:1})
 for (let i=0;i<3;i++) {
   const snapshot=await(await daily()).json()
   assert.ok(snapshot.issues.find(x=>x.id==='fallback.virtuals').deferLaunch)
   assert.equal(sent.length,4)
 }
 web.virtuals.launchFailedScans=2
 await daily()
 await daily()
 assert.equal(sent.length,5)
 assert.match(sent[4].text,/上线量/)
 assert.doesNotMatch(sent[4].text,/ACP/)

 // A public build can lag the collector. Only successive independent scans
 // count, even if the successful job callback is replayed.
 web.virtuals={asOf:iso,aggregates:{asOf:iso}}
 web.staleSections=[]
 assert.deepEqual((await (await daily()).json()).issues,[])
 const scan=async(id,count,proof={problem:'total-drift'})=>{
   web.staleSections=count?['x402Services']:[]
   web.x402CatalogCheck={checkedAt:iso,runId:String(id),failedScans:count,...(count?proof:{})}
   const response=await worker.fetch(new Request('https://worker/event',{
     method:'POST',headers:{Authorization:'Bearer admin-key'},
     body:JSON.stringify({name:'Update Web Sources',id,completedAt:iso,conclusion:'success'})
   }),env)
   return response.json()
 }
 webPublished=structuredClone(web)
 assert.equal((await scan(4020,1)).issues[0].deferCatalog,true)
 assert.equal((await scan(4020,1)).skipped,'duplicate/older event')
 assert.equal(sent.length,5)
 await scan(4021,2)
 assert.equal(sent.length,6)
 assert.match(sent[5].text,/actions\/runs\/4021/)
 webPublished=structuredClone(web)
 assert.deepEqual((await scan(4022,0)).issues,[])
 assert.deepEqual(rawScans,['4020','4021','4022'])
 assert.equal(sent.length,6)
 assert.deepEqual(memory.get('state').notifiedIds,[])
 const shifted={problem:'page-shift',shift:{offset:31040,guard:32,before:1,after:1}}
 await scan(4023,1,shifted)
 assert.equal(sent.length,6)
 await scan(4024,2,shifted)
 assert.equal(sent.length,7)
 await scan(4025,3,{problem:'identity-change'})
 assert.equal(sent.length,8)
 assert.match(sent[7].text,/关键字段.*4025/)
 await scan(4026,4,{problem:'identity-change'})
 assert.equal(sent.length,8)
 await scan(4027,0)
 const declared={reported:{total:5004,asOf:iso},problem:'repeated-url'}
 for(const [id,count] of [[40271,1],[40272,2]]){
   const incident=(await scan(id,count,declared)).issues.find(i=>i.id==='fallback.x402Services')
   assert.equal(incident.referenceOnly,true)
   assert.equal(sent.length,8)
 }
 await scan(40273,0)
 await scan(40280,1,{problem:'url-change'})
 assert.equal(sent.length,9)
 assert.match(sent[8].text,/服务网址.*4028/)
})

test('only the dedicated scheduled event can reach recovery and it is off by default',async()=>{
 const requests=[], waits=[]
 const env={MONITOR_TOKEN:'admin',MONITOR:{idFromName:s=>s,get:id=>({fetch:async r=>{
   requests.push([id,new URL(r.url).pathname,r.method]);return Response.json({})
 }})}}
 const ctx={waitUntil:p=>waits.push(p)},event={cron:'17 6 * * *',scheduledTime:Date.now()}
 await worker.scheduled(event,env,ctx)
 assert.deepEqual(requests,[])
 env.DUNE_RECOVERY='active'
 for(const method of ['GET','POST']){
   const res=await worker.fetch(new Request('https://worker/schedule-guard',{method,headers:{Authorization:'Bearer admin'}}),env)
   assert.equal(res.status,404)
 }
 await worker.scheduled(event,env,ctx)
 await worker.scheduled({...event,cron:'17 7 * * *'},env,ctx)
 await Promise.all(waits)
 assert.deepEqual(requests,[['dune-schedule-guard-v1','/schedule-guard','POST'],['daily-data-monitor-v1','/daily','POST']])
})

test('one selected clock, independent daily monitor, no dispatch through the public Worker',async()=>{
 const crons=JSON.parse(fs.readFileSync(new URL('./wrangler.jsonc',import.meta.url))).triggers.crons
 for(const [mode,expected] of [['off',null],['observe',6],['active',6],['primary-observe',3],['primary',3]]){
   const calls=[],waits=[]
   const env={DUNE_RECOVERY:mode,MONITOR_TOKEN:'admin',MONITOR:{idFromName:s=>s,get:id=>({fetch:async r=>{
     calls.push([id,new URL(r.url).pathname,r.method==='POST' && id.includes('guard')?new Date((await r.json()).scheduledTime).getUTCHours():null])
     return Response.json({})
   }})}}
   for(const cron of crons){
     const hour=Number(cron.split(' ')[1])
     await worker.scheduled({cron,scheduledTime:Date.UTC(2026,11,15,hour,17)},env,{waitUntil:p=>waits.push(p)})
   }
   await Promise.all(waits)
   assert.deepEqual(calls.filter(([id])=>id.includes('guard')),expected?[['dune-schedule-guard-v1','/schedule-guard',expected]]:[])
   assert.deepEqual(calls.filter(([id])=>id.includes('daily')),[['daily-data-monitor-v1','/daily',null]])
   const res=await worker.fetch(new Request('https://worker/schedule-guard',{method:'POST',headers:{Authorization:'Bearer admin'}}),env)
   assert.equal(res.status,404)
 }
})

test('callback pins the build and rechecks once at 2h, watches at 12h, alerts on official expiry at 24h only',async t=>{
  const original=globalThis.fetch, savedNow=Date.now
  t.after(()=>{globalThis.fetch=original;Date.now=savedNow})
  const base=Date.parse('2026-12-30T06:00:00Z'),hour=3600000,iso=h=>new Date(base+h*hour).toISOString()
  let h=0
  Date.now=()=>base+h*hour
  const w=healthyFeeds(iso(0)).web
  const sent=[],reads=[],alarms=[]
  const headSha='c'.repeat(40)
  const memory=new Map([['state',{events:{'Update Web Sources':{id:2,completedAt:iso(0),startedAt:iso(-.1)}},
    bazaarClock:{completedAt:iso(0),officialAt:iso(0),officialDue:iso(24)}}]])
  const ctx={storage:{get:async k=>structuredClone(memory.get(k)),put:async(k,v)=>memory.set(k,structuredClone(v)),
    setAlarm:async at=>alarms.push(at)},blockConcurrencyWhile:f=>f()}
  const env={MONITOR_TOKEN:'admin',EMAIL_ENABLED:'true',DUNE_RECOVERY:'primary',RESEND_API_KEY:'fake',
    ALERT_TO:'test@example.invalid',ALERT_FROM:'test@example.invalid'}
  const object=new MonitorState(ctx,env)
  env.MONITOR={idFromName:s=>s,get:key=>{
    assert.equal(key,'daily-data-monitor-v1')
    return object
  }}
  globalThis.fetch=async (url,options)=>{
    if(url==='https://api.resend.com/emails'){
      sent.push(JSON.parse(options.body))
      return Response.json({id:'simulated'})
    }
    reads.push(url)
    if(url.endsWith('/web-sources.json'))return Response.json(w)
    if(url.endsWith('/agent-supply'))return new Response('<details data-source="x402Services"><summary><strong>5,000</strong></summary>'+
      '<div>Reported by Coinbase <time datetime="'+iso(0)+'">Dec 30 · 06:00 UTC</time></div>'+
      '<b>100</b> provider domains<p>Domain scan · <time datetime="'+iso(0)+'">Dec 30 · 06:00 UTC</time></p></details>')
    if(url.endsWith('/stats/how-many-services-accept-x402'))return new Response('temporarily unavailable',{status:503})
    throw Error('unexpected network')
  }
  const callback=()=>worker.fetch(new Request('https://worker/event',{
    method:'POST',headers:{Authorization:'Bearer admin'},body:JSON.stringify({name:'Update Dashboard',
      id:13,headSha,startedAt:iso(-0.2),completedAt:iso(0),conclusion:'success'})
  }),env)
  assert.equal((await callback()).status,200)
  assert.equal((await (await callback()).json()).skipped,'duplicate/older event')
  assert.ok(reads.some(url=>url.includes('/'+headSha+'/public/')))
  assert.equal(reads.length,5)
  assert.equal(alarms.at(-1),base+2*hour)
  assert.equal(sent.length,0)
  assert.equal((await worker.fetch(new Request('https://worker/bazaar-check',{method:'POST',
    headers:{Authorization:'Bearer admin'}}),env)).status,404)
  h=2
  await object.alarm()
  assert.equal(reads.length,9)
  assert.equal(sent.length,1)
  assert.match(sent[0].text,/官网统计页/)
  assert.equal(alarms.at(-1),base+12*hour)
  h=12
  await object.alarm()
  assert.equal(memory.get('state').bazaarClock.watch,true)
  assert.equal(reads.length,9)
  assert.equal(sent.length,1)
  assert.equal(alarms.at(-1),base+24*hour)
  h=24
  await object.alarm()
  await object.alarm()
  assert.equal(sent.length,2)
  assert.match(sent[1].text,/24 小时/)
  assert.equal(reads.length,10)
  assert.ok(reads.at(-1).endsWith('/main/public/web-sources.json'))
  assert.ok(!reads.some(url=>url.includes('dune')||url.includes('cdp.coinbase')))
  assert.equal(memory.get('state').bazaarNext,null)
  assert.equal(memory.get('state').lastDailyAt,undefined)
  assert.deepEqual(memory.get('state').notifiedIds,['publish.bazaar.stats','web.x402Services'])
})
