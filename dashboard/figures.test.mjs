import test from 'node:test'
import assert from 'node:assert/strict'
import {chartTools} from './chart-tools.mjs'

const light=chartTools(()=>false)
const mode={field:'v',range:'7D',style:'bars',scale:'count'}
const feed=Array.from({length:8},(_,i)=>({l:light.day('2026-12-01',i),v:i+1}))
const render=(data,props={})=>light.view({data,mode,unit:'Daily',title:'Daily x402 activity',config:{},...props}).s

test('rolling URLs stay stable when a new day arrives and saved images retain their data',()=>{
  const initial=render(feed.slice(0,7))
  const fixed=light.figure(initial,'')
  const src=light.filename('activity',mode,'Daily')
  const next=render(feed)
  assert.equal(light.filename('activity',mode,'Daily'),src)
  assert.match(fixed,/28 in total/)
  assert.match(light.figure(next,''),/35 in total/)
  assert.doesNotMatch(fixed,/2026-12-08/)
  assert.match(src,/7d-daily-bars-count-light\.svg$/)
  assert.notEqual(src,chartTools(()=>true).filename('activity',mode,'Daily'))
  assert.notEqual(src,light.filename('activity',mode,'Weekly'))
})
test('Base snapshots keep their scope when the chart has no subtitle',()=>{
  const base=render(feed,{title:'Base agentic transactions per day'})
  assert.match(base.caption,/Curated agent-related contracts/)
  assert.match(light.figure(base,''),/Curated agent-related contracts/)
})

test('grouping keeps actual date limits, partial weeks, missing records and true zeros distinct',()=>{
  const rows=feed.map((r,i)=>({...r,v:i===3?null:i>=6?0:r.v}))
  const s=render(rows,{unit:'Weekly'})
  assert.deepEqual(s.rows.map(r=>r.v),[null,0])
  const svg=light.figure(s,'')
  assert.match(svg,/Partial periods included/)
  assert.match(svg,/2026-12-02 to 2026-12-06 missing/)
  assert.match(svg,/2026-12-07 to 2026-12-08 0/)
  assert.doesNotMatch(svg,/NaN|undefined|in total/)
})
test('filtered shares preserve names, escape markup and use only visible amounts',()=>{
  const config={title:'Activity by facilitator',stack:['A & Co','<B>','Skip'],excluded:new Set([2]),mode:{...mode,scale:'share'},unit:undefined}
  const s=render(feed.map(r=>({...r,v:16,parts:[1,3,12]})),config)
  const svg=light.figure(s,'')
  assert.match(svg,/A &amp; Co 25.00%, &lt;B&gt; 75.00%/)
  assert.doesNotMatch(svg,/Skip|<B>|<script/)
  assert.ok(light.plot(s,674,211).mark.reserved)
})
test('a non-default standard and USD volume use their own units and paths',()=>{
  const s=render([{l:'2026-12-08',v:24,v2:81}],{mode:{...mode,field:'v2'},config:{unit2:'usd'},field:'Volume'})
  assert.match(light.figure(s,''),/\$81/)
  const ucp=light.filename('standards',{...mode,field:'ucp'},undefined)
  assert.notEqual(ucp,light.filename('standards',{...mode,field:'mpp'},undefined))
})

test('standalone charts carry the source unit through aggregation',()=>{
  for (const [title,unitText] of [
    ['Daily x402 activity','EVM transactions and Solana transfers'],
    ['ERC-8004 registrations per day','Mainnet registration events'],
    ['ACP V2 completions per day','ACP V2 · EVM only'],
    ['Legacy ACP memos per day','Base · multiple memos per job'],
  ]) {
    const s=render(feed,{title,unit:'Weekly'})
    assert.ok(s.caption.includes(unitText))
    assert.ok(light.figure(s,'').includes(unitText))
  }
})
