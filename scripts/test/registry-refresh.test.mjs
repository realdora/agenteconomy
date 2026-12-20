// Run the actual extension collector offline with isolated fixtures.
import assert from 'node:assert/strict'
import test from 'node:test'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,mkdirSync,writeFileSync,copyFileSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'

test('registry refresh advances only on a complete, matching scan and keeps unrelated feeds intact', t=>{
  const dir=mkdtempSync(join(tmpdir(),'ae-erc-refresh-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const local=file=>join(dir,file)
  const write=(file,obj)=>writeFileSync(local(file),JSON.stringify(obj))
  for(const name of ['scripts/fetch-coverage-extensions.mjs','scripts/coverage/lib.mjs','scripts/coverage/acp.mjs',
    'scripts/dune/registry-history.mjs','scripts/dune/baseline-lib.mjs','scripts/dune/x402-contract.mjs','scripts/dune/erc8004-sources-window.sql']){
    mkdirSync(dirname(local(name)),{recursive:true})
    copyFileSync(new URL('../../'+name,import.meta.url),local(name))
  }
  mkdirSync(local('public'))
  const days=Array.from({length:7},(_,i)=>'2026-03-0'+(i+1))
  const daily=days.map(day=>({day,agents:5}))
  write('scripts/dune/baselines.json',{erc8004Registry:{cutoff:days[1],daily:daily.slice(0,1)}})
  const recentByChain=days.slice(1).map(day=>({day,chain:'base',registered:5}))
  write('public/data.json',{erc8004Registry:{daily,asOf:'2026-03-08T02:00:00Z',recentByChain}})
  const prior={erc8004Sources:{daily:[],asOf:'2026-02-28'},acpV2:{sentinel:42},runs:{acpV2:{ok:true}}}
  const file='public/coverage-extensions.json'
  writeFileSync(local('mock.mjs'),[
    'const Real=Date',
    'globalThis.Date=class extends Real{constructor(...a){super(...(a.length?a:["2026-03-08T20:00:00Z"]))}}',
    'globalThis.setTimeout=(fn)=>queueMicrotask(fn)',
    'globalThis.fetch=async url=>{',
    ' if(!url.startsWith("https://offline.invalid/"))throw Error("unexpected request")',
    ' const mock=JSON.parse(process.env.FIXTURE)',
    ' if(url.endsWith("/usage"))return Response.json({billing_periods:[{start_date:"2026-03-01",end_date:"2026-04-01",credits_used:1}]})',
    ' return Response.json(mock)',
    '}',
    'await import("./scripts/fetch-coverage-extensions.mjs")',
  ].join('\n'))
  for(const problem of ['none','partial','missing','duplicate','changed','wrong-chain']){
    write(file,prior)
    const rows=days.map(period=>({period,blockchain:'base',contract_address:'0x123',source:'example.com',registered:5,unique_owners:1}))
    if(problem==='missing')rows.splice(1,1)
    if(problem==='duplicate')rows.push(rows[1])
    if(problem==='changed')rows[2].registered++
    if(problem==='wrong-chain')rows[2].blockchain='elysium'
    const fixture={execution_id:'offline',state:'QUERY_STATE_COMPLETED',execution_cost_credits:2,is_partial:problem==='partial',result:{rows,metadata:{total_row_count:rows.length}}}
    execFileSync(process.execPath,['mock.mjs'],{cwd:dir,stdio:'pipe',env:{DUNE_API_KEY:'synthetic',DUNE_API_BASE:'https://offline.invalid',
      FIXTURE:JSON.stringify(fixture),COVERAGE_WINDOW_START:days[0],COVERAGE_SERIES:'erc8004Sources'}})
    const out=JSON.parse(readFileSync(local(file)))
    assert.deepEqual(out.acpV2,prior.acpV2)
    assert.deepEqual(out.runs.acpV2,prior.runs.acpV2)
    assert.equal(out.runs.erc8004Sources.ok,problem==='none',out.runs.erc8004Sources.lastError)
    if(problem==='none'){
      assert.equal(out.erc8004Sources.reconcile.history.matchedDays,7)
      assert.deepEqual(out.erc8004Sources.reconcile.byChain,{verified:days.slice(1),pending:[days[0]]})
      assert.equal(out.erc8004Sources.last7.total,35)
    }else {
      assert.deepEqual(out.erc8004Sources,prior.erc8004Sources)
      assert.equal(out.runs.erc8004Sources.lastErrorCredits,2)
      const log=execFileSync(process.execPath,['mock.mjs'],{cwd:dir,stdio:'pipe',encoding:'utf8',
        env:{DUNE_API_KEY:'synthetic',DUNE_API_BASE:'https://offline.invalid',GITHUB_OUTPUT:local('outputs'),
          FIXTURE:'{}',COVERAGE_SERIES:'erc8004Sources'}})
      assert.match(log,/nothing to do/)
      assert.match(readFileSync(local('outputs'),'utf8'),/failed=true/)
      assert.deepEqual(JSON.parse(readFileSync(local(file))),out)
    }
  }
})
