// Run the actual collector against unavailable sources in a private scratch tree.
// This test never writes to the checkout or makes an outbound request.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,mkdirSync,copyFileSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
import {spawnSync,execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../../',import.meta.url))
const read=file=>JSON.parse(readFileSync(file,'utf8'))
function scratch(t){
  const dir=mkdtempSync(join(tmpdir(),'ae-web-fallback-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const local=file=>join(dir,file)
  for(const name of ['public/data.json','scripts/fetch-web-sources.js','scripts/dune/x402-contract.mjs',
    'scripts/quality/supply.mjs','scripts/quality/bazaar.mjs','scripts/quality/web-catalog.mjs','scripts/quality/catalog-health.mjs','scripts/quality/registry-walk.mjs',
    'scripts/quality/virtuals-history.mjs','scripts/quality/openrouter.mjs','scripts/coverage/lib.mjs',
    ...['radar.mjs','radar-state.mjs','radar-seed.json','watch.mjs','sources.mjs'].map(k=>'scripts/commerce/'+k)]){
    mkdirSync(dirname(local(name)),{recursive:true})
    copyFileSync(join(root,name),local(name))
  }
  writeFileSync(local('package.json'),'{"type":"module"}')
  mkdirSync(local('ops'))
  return {dir,local}
}
test('failed web sections stay dated while an independent mirror refreshes even if discovery is missing or malformed',t=>{
  const {dir,local}=scratch(t)
  const prev=read(join(root,'public/web-sources.json'))
  prev.inferenceDemand.asOf='2000-01-01T00:00:00Z'
  prev.devAdoption.asOf='2000-01-01T00:00:00Z'
  prev.agentSupply.asOf='2001-01-01T00:00:00Z'
  prev.agentSupply.smitheryAsOf='2000-01-01T00:00:00Z'
  delete prev.commerceMonitor
  delete prev.x402TokenSplit
  prev.x402Services.asOf='2001-01-01T00:00:00Z'
  delete prev.x402CatalogCheck
  const fixture=[
    'const row={date:"2026-12-01",model_permaslug:"model/duplicate",total_tokens:"12"}',
    'globalThis.fetch=async(url)=>String(url).endsWith("/rankings-daily")?Response.json({data:[row,row]}):new Response("",{status:429,headers:{"retry-after":"3600"}})',
    'globalThis.setTimeout=(fn)=>setImmediate(fn)',
    'await import("./scripts/fetch-web-sources.js")'
  ].join('\n')
  writeFileSync(local('offline.mjs'),fixture)
  const watch={date:'2026-12-14',sources:{shopify:{title:'private candidate'}}}
  for(const sidecar of [null,'{',JSON.stringify(watch)]){
    if(sidecar)writeFileSync(local('ops/commerce-watch.json'),sidecar)
    writeFileSync(local('public/web-sources.json'),JSON.stringify(prev))
    const result=spawnSync(process.execPath,['offline.mjs'],{cwd:dir,env:{OPENROUTER_API_KEY:'mock'},timeout:12000,stdio:'pipe'})
    assert.equal(result.status,0,result.stderr?.toString())
    assert.match(result.stderr.toString(),/Duplicate OpenRouter model/)
    const out=read(local('public/web-sources.json'))
    assert.equal(out.x402CatalogCheck.failedScans,1)
    assert.equal(out.x402CatalogCheck.problem,'unavailable')
    assert.equal(out.x402CatalogCheck.missingReports,1)
    for(const key of ['devAdoption','x402Services','inferenceDemand']){
      assert(out.staleSections.includes(key))
      assert.deepEqual(out[key],prev[key])
    }
    assert(out.staleSections.includes('agentSupply'))
    assert.equal(out.agentSupply.asOf,prev.agentSupply.asOf)
    assert.equal(out.agentSupply.smitheryAsOf,prev.agentSupply.smitheryAsOf)
    assert.equal(out.agentSupply.smitheryStatus,'historical')
    assert.match(out.agentSupply.note,/historical/i)
    assert.equal(out.x402TokenSplit.asOf,read(local('public/data.json')).x402.tokenSplit.asOf)
    assert(!out.staleSections.includes('x402TokenSplit'))
    if(!sidecar)assert.equal(out.commerceMonitor,undefined)
    else if(sidecar==='{')assert.equal(out.commerceMonitor.total,0)
    else assert.deepEqual(out.commerceMonitor,{date:watch.date,total:1,failed:[]})
  }
})

test('the production entry point persists a failed scan once and updates the declaration again without paging',t=>{
  const {dir,local}=scratch(t)
  const prev=read(join(root,'public/web-sources.json'))
  prev.x402Services.asOf='2001-01-01T00:00:00Z'
  delete prev.x402CatalogCheck
  writeFileSync(local('public/web-sources.json'),JSON.stringify(prev))
  // Fixed mid-day time so running the test around UTC midnight cannot flip days.
  writeFileSync(local('mock.mjs'),[
    'const time=Date.parse("2026-12-30T06:00:00Z")+(Number(process.env.GITHUB_RUN_ID)-81)*21600000',
    'Date.now=()=>time',
    'globalThis.fetch=async url=>{',
    ' if(String(url).includes("api.cdp.coinbase.com")){',
    '  const p=new URL(url).searchParams',
    '  if(p.get("limit")==="20")return Response.json({pagination:{limit:20,offset:0,total:59000+Number(process.env.GITHUB_RUN_ID)},items:[{resource:"https://test.invalid/"}]})',
    '  console.log("daily walk requested")',
    ' }',
    ' return new Response("",{status:429,headers:{"retry-after":"3600"}})',
    '}',
    'const native=globalThis.setTimeout',
    'globalThis.setTimeout=(fn,ms)=>ms>=30000?native(fn,ms):setImmediate(fn)',
    'await import("./scripts/fetch-web-sources.js")'
  ].join('\n'))
  for(const id of ['81','82','83']){
    const log=execFileSync(process.execPath,['mock.mjs'],{cwd:dir,env:{GITHUB_RUN_ID:id},encoding:'utf8',timeout:12000})
    const w=read(local('public/web-sources.json')),c=w.x402CatalogCheck
    assert.equal(log.includes('daily walk requested'),id==='81')
    assert.equal(c.mode,'daily-v1')
    assert.equal(c.runId,id)
    assert.equal(c.reported.total,59000+Number(id))
    assert.equal(c.scan.runId,'81')
    assert.equal(c.failedScans,1)
    assert.equal(c.missingReports,undefined)
    assert.deepEqual(w.x402Services,prev.x402Services)
    assert.deepEqual(w.staleSections.filter(k=>k.startsWith('x402')),['x402Services'])
  }
})
