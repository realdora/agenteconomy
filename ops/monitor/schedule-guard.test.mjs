import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {healthyFeeds} from './fixtures/healthy-feeds.mjs'
import {recover,reviewedWorkflow,recoveryIssues} from './schedule-guard.mjs'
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
      assert.equal(init.redirect,'error')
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
test('the recovery target is the reviewed, unmodified workflow',()=>{
  const text=readFileSync(new URL('../../.github/workflows/update-data.yml',import.meta.url))
  const sha=createHash('sha1').update('blob '+text.length+'\0').update(text).digest('hex')
  assert.equal(sha,reviewedWorkflow)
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
