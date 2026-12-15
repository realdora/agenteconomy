import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {healthyFeeds} from './fixtures/healthy-feeds.mjs'
import {recover,reviewedWorkflow,primaryWorkflow,recoveryIssues,collectionIssues} from './schedule-guard.mjs'
import {checkCollection} from './check-collection.mjs'
import {RECEIPT_QUERIES} from './dune-receipts.mjs'

const now=Date.parse('2026-12-14T06:17:00Z')
const yesterday='2026-12-13T10:43:55Z'
function setup(){
  const data=healthyFeeds(yesterday).canonical
  const wf={id:123,state:'active',path:'.github/workflows/update-data.yml'}
  const run={workflow_id:123,id:1,status:'completed',conclusion:'success',head_branch:'main',created_at:yesterday,updated_at:yesterday}
  const ledger={checkedAt:new Date(now).toISOString(),queries:Object.fromEntries(Object.entries(RECEIPT_QUERIES).map(([key,id])=>
    [key,{records:[{queryKey:key,queryId:id,phase:'completed',day:'2026-12-13'}]}]))}
  const state=new Map(),posts=[]
  const f={data,wf,run,ledger,state,posts,sha:reviewedWorkflow,total_count:1}
  const storage={get:async k=>state.get(k),put:async(k,v)=>state.set(k,v)}
  f.inputs={env:{DUNE_RECOVERY:'active',DUNE_RECOVERY_GITHUB_TOKEN:'test-only'},scheduledTime:now,
    storage,clock:()=>now,receipts:async()=>ledger,fetcher:async(url,init)=>{
      assert.equal(init.redirect,'manual')
      assert.equal(new URL(url).origin,'https://api.github.com')
      if(init.method==='POST'){
        posts.push([url,init.body,state.get('guard')?.status])
        return f.send?f.send():Response.json({workflow_run_id:987})
      }
      if(url.includes('public/data.json'))return Response.json(f.data)
      if(url.includes('/contents/'))return Response.json({sha:f.sha})
      if(url.includes('/runs?'))return Response.json({total_count:f.total_count,workflow_runs:[run]})
      return Response.json(wf)
    }}
  return f
}
test('only the reviewed dispatch-only definition can run on the primary clock',()=>{
  const text=readFileSync(new URL('../../.github/workflows/update-data.yml',import.meta.url))
  const sha=createHash('sha1').update('blob '+text.length+'\0').update(text).digest('hex')
  const native=/^  schedule:/m.test(text.toString())
  assert.equal(sha,native?reviewedWorkflow:primaryWorkflow)
  if(!native){
    assert.doesNotMatch(text.toString(),/\bcron:/)
    assert.match(text.toString(),/scheduled_day:[\s\S]*node ops\/monitor\/check-collection.mjs[\s\S]*node scripts\/fetch-data.js/)
  }
})

test('public observation sends only GET without credentials and stops on rate limiting',async()=>{
  for(const limited of [false,true]){
    const f=setup(),get=f.inputs.fetcher
    f.inputs.env={DUNE_RECOVERY:'observe'}
    f.inputs.fetcher=async(url,params)=>{
      assert.equal(params.method,'GET')
      assert.equal('Authorization' in params.headers,false)
      return limited?new Response(null,{status:403}):get(url,params)
    }
    assert.equal((await recover(f.inputs)).status,limited?'check-failed':'would-dispatch')
    assert.equal(f.posts.length,0)
  }
})

test('one dispatch from main without overrides, durable intent before network',async()=>{
  const f=setup(),result=await recover(f.inputs)
  assert.equal(result.status,'sent')
  assert.equal(result.runId,987)
  assert.deepEqual(await recover(f.inputs),result)
  assert.deepEqual(f.posts,[['https://api.github.com/repos/realdora/agenteconomy/actions/workflows/update-data.yml/dispatches','{"ref":"main"}','intent']])
  assert.deepEqual(recoveryIssues(result,now),[])
  assert.equal(recoveryIssues(result,now+86400000)[0].id,'recovery.missing')
})
for(const [name,modify,expected] of [
  ['off',f=>{f.inputs.env.DUNE_RECOVERY='off';f.inputs.fetcher=()=>assert.fail()},'off'],
  ['observation only',f=>f.inputs.env.DUNE_RECOVERY='observe','would-dispatch'],
  ['wrong time',f=>f.inputs.scheduledTime=now-3600000,'outside-window'],
  ['delayed trigger',f=>f.inputs.clock=()=>now+1800000,'outside-window'],
  ['current',f=>f.data=healthyFeeds('2026-12-14T04:30:00Z').canonical,'current'],
  ['only chains current',f=>f.data.x402.chainsAsOf='2026-12-13T23:59:59Z','partial'],
  ['partial execution',f=>f.data.meta.queries.x402Chains.executedAt='2026-12-14T00:01:00Z','partial'],
  ['queued',f=>f.run.status='queued','busy'],
  ['executing',f=>f.run.status='in_progress','busy'],
  ['failure today',f=>{f.run.updated_at='2026-12-14T03:00:00Z';f.run.conclusion='failure'},'already-ran'],
  ['prior failure',f=>f.run.conclusion='failure','check-failed'],
  ['missing run id',f=>delete f.run.id,'check-failed'],
  ['invalid timeline',f=>f.run.updated_at='2026-12-12T10:00:00Z','check-failed'],
  ['previous unclosed receipt',f=>f.ledger.queries.olas.records[0].phase='intent','unresolved'],
  ['paid today',f=>f.ledger.queries.x402Daily.records[0].day='2026-12-14','has-receipts'],
  ['incomplete ledger',f=>delete f.ledger.queries.x402Daily,'check-failed'],
  ['disabled task',f=>f.wf.state='disabled_manually','check-failed'],
  ['unreviewed workflow',f=>f.sha='other','check-failed'],
  ['truncated listing',f=>f.total_count=101,'check-failed'],
  ['invalid feed',f=>f.data.x402.daily.pop(),'check-failed'],
  ['credit hold',f=>f.data.meta.queries.olas.refreshHold='exceeded','check-failed'],
  ['no token',f=>delete f.inputs.env.DUNE_RECOVERY_GITHUB_TOKEN,'check-failed'],
  ['API unavailable',f=>f.inputs.fetcher=async()=>new Response('',{status:503}),'check-failed'],
]){
  test('no dispatch on '+name,async()=>{
    const f=setup();modify(f)
    assert.equal((await recover(f.inputs)).status,expected)
    assert.equal(f.posts.length,0)
  })
}
for(const [name,send,status] of [
  ['timeout',()=>{throw Error('opaque')},'unknown'],
  ['unexpected success response',()=>Response.json({}),'unknown'],
  ['refusal',()=>new Response('',{status:403}),'rejected'],
  ['legacy acceptance',()=>new Response(null,{status:204}),'sent']
]){
  test(name+' never automatically retries',async()=>{
    const f=setup();f.send=send
    const a=await recover(f.inputs)
    assert.equal(a.status,status)
    assert.equal(recoveryIssues(a,now).length,status==='sent'?0:1)
    assert.deepEqual(await recover(f.inputs),a)
    assert.equal(f.posts.length,1)
  })
}

test('observation identifies failed reads without persisting private details',async()=>{
  for(const [path,status,reason] of [['public/data.json',429,'rate-limited'],['/runs?',503,'http-503'],['/contents/.github',403,'http-403'],['public/data.json',200,'invalid-json']]){
    const f=setup(),get=f.inputs.fetcher
    f.inputs.env={DUNE_RECOVERY:'observe'}
    f.inputs.fetcher=async(url,params)=>url.includes(path)?new Response('private body',{status}):get(url,params)
    const result=await recover(f.inputs)
    assert.equal(result.status,'check-failed')
    assert.deepEqual(result.failure,{stage:path==='/runs?'?'runs':path==='/contents/.github'?'definition':'feed',reason})
    assert.equal(f.state.get('guard'),result)
    assert.ok(!JSON.stringify(result).includes('private'))
    assert.ok(recoveryIssues(result,now)[0].detail.includes(reason))
    assert.deepEqual(f.posts,[])
  }
})
test('receipt checks and workflow drift fail closed, including an expired observation',async()=>{
  for(const [stage,reason,mutate] of [
    ['receipts','timeout',f=>f.inputs.receipts=()=>{throw new DOMException('private','TimeoutError')}],
    ['receipt-validation','unverified',f=>delete f.ledger.queries.olas],
    ['run-validation','unverified',f=>f.total_count=2],
    ['definition','unreviewed',f=>f.sha='other'],
    ['feed','rate-limited',f=>f.inputs.fetcher=async()=>new Response('private',{status:403,headers:{'x-ratelimit-remaining':'0'}})],
    ['clock','expired',f=>{let time=now;f.inputs.clock=()=>time;f.inputs.env={DUNE_RECOVERY:'observe'};f.inputs.receipts=async()=>{
      time+=1800001;f.ledger.checkedAt=new Date(time).toISOString();return f.ledger
    }}],
  ]){
    const f=setup()
    mutate(f)
    const result=await recover(f.inputs)
    assert.equal(result.status,'check-failed')
    assert.deepEqual(result.failure,{stage,reason})
    assert.equal(f.posts.length,0)
    assert.ok(!JSON.stringify(result).includes('private'))
  }
})

const start=Date.parse('2026-12-14T03:17:00Z')
function primary(){
  const f=setup()
  f.inputs.env.DUNE_RECOVERY='primary'
  f.inputs.clock=()=>start
  f.inputs.scheduledTime=start
  f.ledger.checkedAt=new Date(start).toISOString()
  f.sha=primaryWorkflow
  return f
}
test('primary sends one dated dispatch with no cost overrides, never a 06:17 retry',async()=>{
  for(const ambiguous of [true,false]){
    const f=primary()
    if(ambiguous)f.send=()=>{throw Error('response lost')}
    const result=await recover(f.inputs)
    assert.equal(result.status,ambiguous?'unknown':'sent')
    assert.deepEqual(await recover(f.inputs),result)
    assert.equal((await recover({...f.inputs,clock:()=>now,scheduledTime:now})).status,'outside-window')
    assert.equal(f.posts.length,1)
    assert.equal(f.posts[0][2],'intent')
    assert.deepEqual(JSON.parse(f.posts[0][1]),{ref:'main',inputs:{scheduled_day:'2026-12-14'}})
  }
})
test('Workers treats a redirected read as missing evidence and a redirected write as ambiguous',async()=>{
  for(const method of ['GET','POST']){
    const f=primary(),request=f.inputs.fetcher
    let redirects=0
    f.inputs.fetcher=async(url,init)=>{
      assert.equal(init.redirect,'manual')
      assert.equal(new URL(url).origin,'https://api.github.com')
      if(init.method!==method)return request(url,init)
      redirects++
      return Response.redirect('https://example.invalid/never-follow',307)
    }
    const result=await recover(f.inputs)
    assert.equal(result.status,method==='GET'?'check-failed':'unknown')
    if(method==='GET')assert.equal(result.failure.reason,'http-307')
    assert.deepEqual(await recover(f.inputs),result)
    assert.equal(redirects,1)
  }
})
for(const [name,mutate,status] of [
  ['native schedule still present',f=>f.sha=reviewedWorkflow,'check-failed'],
  ['prior mode already checked today',f=>f.state.set('guard',{day:'2026-12-14',status:'intent'}),'intent'],
  ['no dispatch permission',f=>delete f.inputs.env.DUNE_RECOVERY_GITHUB_TOKEN,'check-failed'],
  ['shadow mode against current cron',f=>{f.inputs.env.DUNE_RECOVERY='primary-observe';f.sha=reviewedWorkflow},'would-dispatch'],
  ['shadow mode against new definition',f=>f.inputs.env.DUNE_RECOVERY='primary-observe','would-dispatch'],
  ['today paid',f=>f.ledger.queries.olas.records[0].day='2026-12-14','has-receipts'],
  ['prior run pending',f=>f.run.status='queued','busy'],
  ['stale receipt snapshot',f=>f.ledger.checkedAt=yesterday,'check-failed'],
  ['unresolved older receipt',f=>f.ledger.queries.olas.records[0].phase='executing','unresolved'],
  ['execution claiming a missing daily row',f=>f.data.meta.queries.x402Daily.executedAt='2026-12-14T01:00:00Z','check-failed'],
  ['partial execution',f=>f.data.meta.queries.baseAgentic.executedAt='2026-12-14T01:00:00Z','partial']
])test('primary refuses to post with '+name,async()=>{
  const f=primary()
  mutate(f)
  assert.equal((await recover(f.inputs)).status,status)
  assert.equal(f.posts.length,0)
})
test('receipt or data race, invalid target and overnight queue all fail before Dune',async()=>{
  const runner=()=>{
    const f=primary()
    const requests=[]
    const args={data:f.data,clock:f.inputs.clock,env:{GITHUB_WORKFLOW_REF:'realdora/agenteconomy/.github/workflows/update-data.yml@refs/heads/main',
      GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',MONITOR_TOKEN:'test-only',
      SCHEDULED_DAY:'2026-12-14',DATA_MONITOR_URL:'https://agenteconomy-data-monitor.facto-sync-worker.workers.dev'},
      fetcher:async(url,init)=>{requests.push([url,init.method,init.redirect]);return Response.json(f.ledger)}}
    return {f,args,requests}
  }
  const ok=runner()
  await checkCollection(ok.args)
  assert.deepEqual(ok.requests,[[ok.args.env.DATA_MONITOR_URL+'/dune-receipts/status','GET','error']])
  for(const change of [
    o=>o.f.ledger.queries.olas.records[0].day='2026-12-14',
    o=>o.f.ledger.queries.olas.records[0].phase='intent',
    o=>delete o.f.ledger.queries.olas,
    o=>o.args.data=healthyFeeds('2026-12-14T01:00:00Z').canonical,
    o=>o.args.clock=()=>now,
    o=>o.args.env.GITHUB_RUN_ATTEMPT='2',
    o=>o.args.env.SCHEDULED_DAY='2026-12-13',
    o=>o.args.env.GITHUB_WORKFLOW_REF='other',
    o=>o.args.env.DATA_MONITOR_URL='https://invalid.example',
    o=>o.args.fetcher=()=>new Response(null,{status:503}),
  ]){
    const o=runner()
    change(o)
    await assert.rejects(checkCollection(o.args))
    assert.ok(o.requests.every(([url])=>url===ok.requests[0][0]))
  }
})
test('daily confirmation checks the callback identity, status and actual data separately',()=>{
  const record={day:'2026-12-14',at:new Date(start).toISOString(),mode:'primary',status:'sent',runId:987}
  const good={id:987,conclusion:'success',completedAt:'2026-12-14T03:29:00Z'}
  const data=healthyFeeds(good.completedAt).canonical
  const inspect=(event,feed=data)=>collectionIssues(record,event,feed,now).map(i=>i.id)
  assert.deepEqual(inspect(good),[])
  for(const event of [undefined,{...good,id:990},{...good,conclusion:'failure'},{...good,completedAt:yesterday}]){
    assert.deepEqual(inspect(event),['recovery.unconfirmed'])
  }
  assert.deepEqual(inspect(good,setup().data),['recovery.incomplete'])
  assert.deepEqual(inspect(undefined,{}),['recovery.unconfirmed','recovery.incomplete'])
  assert.equal(recoveryIssues(null,now,'primary')[0].id,'recovery.missing')
  assert.equal(recoveryIssues({...record,mode:'observe'},now,'primary')[0].id,'recovery.missing')
})
