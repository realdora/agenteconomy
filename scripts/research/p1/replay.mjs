// Replay the original publication history, never an API. Run from repo root.
import {createHash} from 'node:crypto'
import {mainnetPayaiPayers} from '../../../ops/monitor/coverage.mjs'
import {evidence,replay} from '../../../ops/audit/verification-20261212/payai-solana.mjs'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {metrics,transfers} from './metrics.mjs'
import {baseFlows} from '../../quality/base-flows.mjs'
import {addDays} from '../../coverage/lib.mjs'

const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim()
const file='public/coverage-extensions.json'
const rev=git('rev-parse','9c3e554^{commit}')
const byDay=new Map(),end='2026-12-10',start=addDays(end,-29)
for(const commit of git('log','--first-parent','--format=%H',rev,'--',file).split('\n')){
  const feed=JSON.parse(git('show',commit+':'+file)),run=feed.runs.acpV2
  if(!run?.ok || !run.executionId || run.window.end!==feed.acpV2.asOf || run.collectedDay<=run.window.end)continue
  for(let day=run.window.start;day<=run.window.end;day=addDays(day,1)){
    if(day<start || day>end || byDay.has(day))continue
    byDay.set(day,{commit,execution:run.executionId,rows:feed.acpV2.daily.filter(r=>r.day===day)})
  }
  if(byDay.size===30)break
}
assert.equal(byDay.size,30)
const jobs={days:[...byDay.keys()],rows:[...byDay.values()].flatMap(r=>r.rows),evidence:rev}
const report=metrics({end,asOf:'2026-12-12',jobs})
assert.equal(report.completedAgentJobs,248)
const audit=name=>JSON.parse(readFileSync(new URL('../../../ops/audit/verification-20261212/'+name+'.json',import.meta.url)))
const batch=audit('rechecked'),wallet=audit('DayDreams')
const times=new Map(wallet.transactions.map(t=>[t.hash,t.time]))
const sample=batch.transactions.filter(t=>times.has(t.hash))
assert.equal(sample.length,69)
const flows=baseFlows({...batch,transactions:sample})
const singles=sample.flatMap((t,i)=>{
  if(flows[i].kind!=='single')return []
  const {src,dst,units}=t.logs[0]
  return [{chainId:8453,hash:t.hash,day:new Date(times.get(t.hash)*1000).toISOString().slice(0,10),src,dst,microUSDC:units}]
})
assert.equal(singles.length,67)
const addresses=audit('receipts').support
const mappings=Object.entries(JSON.parse(readFileSync(new URL('../../dune/owned/repairs/2026-12-12.json',import.meta.url))).addresses)
  .map(([project,address])=>{
    const support=addresses.find(r=>r.project===project.toLowerCase() && r.matched.some(([a])=>a===address))
    assert.equal(support.http,200)
    return {project,address,chain:project==='OpenFacilitator'?'solana':'base',role:'facilitator',observed:'2026-12-12',evidence:support.url}
  })
const {observed,sources,dexter}=audit('registry-observations')
const rpc=JSON.parse(readFileSync(new URL('../../dune/owned/repairs/2026-12-12-base.json',import.meta.url)))
for(const [project,proof] of [['pieverse',audit('facilitator-followup').receipts],['Dexter',dexter]]){
  const sender=rpc.senders[project],source=sources.find(s=>s.project===project.toLowerCase())
  assert.equal(source.status,200)
  assert.equal(createHash('sha256').update(JSON.stringify(proof)).digest('hex'),sender.receiptSha256)
  assert.equal(proof.chain,8453)
  assert.equal(proof.from,sender.address)
  assert.equal(sender.chain,'base')
  assert(source.signers['eip155:*'].some(a=>a.toLowerCase()===proof.from))
  assert.equal(proof.txs.length,sender.counts.reduce((n,k)=>n+k,0))
  mappings.push({project,address:proof.from,chain:sender.chain,role:'facilitator',observed,
    evidence:source.url,receiptSha256:sender.receiptSha256})
}
assert.equal(new Set(mappings.map(r=>r.chain+'/'+r.address)).size,5)
const {report:sol}=replay(evidence()),ref=audit('payai-coverage')
assert.deepEqual(sol,audit('payai-solana-summary'))
assert.deepEqual(sol.days.map(d=>d.day),rpc.days)
const latest=ref.observations.filter(r=>r.status==='observed').at(-1)
const kinds=latest.kinds.map(([network,feePayer])=>({network,extra:{feePayer}}))
assert(mainnetPayaiPayers({kinds}).includes(sol.address))
assert.equal(sol.address,ref.main)
assert(!mappings.some(r=>r.address===sol.address))
const solanaSample={scope:'PayAI Solana mainnet fee payer. Transfers only, outside the five staged daily additions. No verified purchases.',
  address:sol.address,evidence:ref.source,observed:latest.day,days:sol.days,total:sol.total}
console.log(JSON.stringify({report,scope:'Virtuals ACP V2 completion events, three EVM networks. Null means missing evidence.',
  jobsByDay:Object.fromEntries([...byDay].sort().map(([day,r])=>[day,{execution:r.execution,commit:r.commit,events:r.rows.reduce((n,t)=>n+t.completed,0)}])),
  transferSample:{scope:'One DayDreams Base sender, Dec 5–11, single positive USDC movements only. No verified purchases.',records:singles.length,...transfers(singles)},
  solanaSample,mappings},null,2))
