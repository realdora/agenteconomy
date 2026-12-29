// Run the actual collector against unavailable sources in a private scratch tree.
// This test never writes to the checkout or makes an outbound request.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,mkdirSync,copyFileSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../../',import.meta.url))
const read=file=>JSON.parse(readFileSync(file,'utf8'))
test('failed web sections stay dated while an independent mirror refreshes even if discovery is missing or malformed',t=>{
  const dir=mkdtempSync(join(tmpdir(),'ae-web-fallback-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const local=file=>join(dir,file)
  for(const name of ['public/data.json','scripts/fetch-web-sources.js','scripts/dune/x402-contract.mjs',
    'scripts/quality/supply.mjs','scripts/quality/web-catalog.mjs','scripts/quality/catalog-health.mjs','scripts/quality/registry-walk.mjs',
    'scripts/quality/virtuals-history.mjs',
    ...['radar.mjs','radar-state.mjs','radar-seed.json','watch.mjs','sources.mjs'].map(k=>'scripts/commerce/'+k)]){
    mkdirSync(dirname(local(name)),{recursive:true})
    copyFileSync(join(root,name),local(name))
  }
  writeFileSync(local('package.json'),'{"type":"module"}')
  mkdirSync(local('ops'))
  const prev=read(join(root,'public/web-sources.json'))
  prev.devAdoption.asOf='2000-01-01T00:00:00Z'
  prev.agentSupply.asOf='2001-01-01T00:00:00Z'
  prev.agentSupply.smitheryAsOf='2000-01-01T00:00:00Z'
  delete prev.commerceMonitor
  delete prev.x402TokenSplit
  delete prev.x402CatalogCheck
  const fixture=[
    'globalThis.fetch=async()=>new Response("",{status:429,headers:{"retry-after":"3600"}})',
    'globalThis.setTimeout=(fn)=>setImmediate(fn)',
    'await import("./scripts/fetch-web-sources.js")'
  ].join('\n')
  writeFileSync(local('offline.mjs'),fixture)
  const watch={date:'2026-12-14',sources:{shopify:{title:'private candidate'}}}
  for(const sidecar of [null,'{',JSON.stringify(watch)]){
    if(sidecar)writeFileSync(local('ops/commerce-watch.json'),sidecar)
    writeFileSync(local('public/web-sources.json'),JSON.stringify(prev))
    execFileSync(process.execPath,['offline.mjs'],{cwd:dir,env:{},timeout:12000,stdio:'pipe'})
    const out=read(local('public/web-sources.json'))
    assert.equal(out.x402CatalogCheck.failedScans,1)
    assert.equal(out.x402CatalogCheck.problem,'unavailable')
    assert.equal(out.x402CatalogCheck.missingReports,1)
    for(const key of ['devAdoption','x402Services']){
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
