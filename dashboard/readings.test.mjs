import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chartDistribution} from './distribution.mjs'
import {chartTools} from './chart-tools.mjs'
import {supplyPage} from './supply.mjs'
import {metricNote} from './quality-note.mjs'

test('each overview export points at the matching permanent source chart',()=>{
  for(const path of ['/','/index.html']){
    const api=chartDistribution({location:new URL('https://dashboard.agenteconomy.to'+path+'?ignore=1')})
    for(const [id,slug] of Object.entries({activity:'x402',erc8004:'erc-8004','acp-v2':'virtuals-acp',tempo:'tempo-mpp'})){
      assert.equal(api.sourcePath(id),'/'+slug)
      for(const type of ['snapshot_link','snapshot_native','live_embed','fixed_embed']){
        const u=new URL(api.link(id,type))
        assert.equal(u.pathname+u.hash,'/'+slug+'#'+id)
        assert.equal(u.searchParams.get('utm_content'),id)
        assert.equal(u.searchParams.has('ignore'),false)
      }
    }
  }
})

test('x402 snapshots and embeds reflect the coverage notice supplied at build time',()=>{
  const tools=chartTools(()=>false)
  for(const incomplete of [false,true]){
    const subtitle='EVM transactions and Solana transfers'+(incomplete?' · PayAI Solana coverage incomplete':'')
    const {s}=tools.view({title:'Daily x402 activity',data:[{l:'2026-01-03',v:12}],
      config:{subtitle},mode:{range:'7D',field:'v'},unit:'Weekly'})
    assert.equal(s.caption.includes('PayAI'),incomplete)
    assert.equal(tools.figure(s,'').includes('PayAI'),incomplete)
  }
})

function render({share,providers=3,registrations=0,stale=false,reported,withheld=false,check}={}){
  const w={
    updatedAt:'2026-01-01',staleSections:stale?['x402Services']:[],
    x402CatalogCheck:{checkedAt:'2026-01-01',failedScans:stale?1:0,reported,...check},agentSupply:{officialMcpServers:12345,smitheryMcpServers:91},
    virtuals:{acpRegisteredAgents:registrations},x402Services:{uniqueProviders:providers,
      totalListings:108,top2ListingSharePct:share,asOf:'2025-12-30'}
  }
  const observation=id=>({
    id,asOf:id==='x402Services'?w.x402Services.asOf:'2026-01-01',
    publication:id==='agentSupply'||(id==='x402Services'&&withheld)?'withheld':id==='smithery'?'historical':'snapshot',
    freshness:stale&&id==='x402Services'?'review':'within window',source:id,
  })
  return supplyPage({w,observation,noteFor:id=>metricNote(observation(id),w),esc:String,fmt:n=>n.toLocaleString('en-US')})
}
test('supply keeps withheld, absent, zero and archived figures distinct',()=>{
  const html=render()
  assert.match(html,/MCP pagination unverified/)
  assert.doesNotMatch(html,/12,345|class="blocks"/)
  assert.match(html,/Historical[\s\S]*?<strong>91<\/strong>/)
  assert.match(html,/Registered agents[\s\S]*?<strong>0<\/strong>/)
  assert.match(html,/Agents launched<em>Unavailable<\/em>[\s\S]*?<strong>—<\/strong>/)
})
test('new totals, dates and shares come from their own feed even on fallback',()=>{
  const html=render({providers:27,share:11.2,stale:true,registrations:248})
  assert.match(html,/Domain scan[\s\S]*?datetime="2025-12-30"/)
  assert.match(html,/No current total from Coinbase/)
  assert.match(html,/<strong>248<\/strong>/)
  assert.match(html,/<b>27<\/b> provider domains/)
  assert.match(html,/11.2%/)
  assert.equal((html.match(/class="full"/g)||[]).length,11)
  assert.equal((html.match(/<i[ >]/g)||[]).length,100)
})

test('only Coinbase supplies the public listing count, with an independent date for provider statistics',()=>{
  const reported={total:132,asOf:'2025-12-31T14:37:05Z'}
  const html=render({reported,stale:true,providers:27,share:7}).split('id="listings"')[1]
  assert.match(html,/Service listings[\s\S]*?datetime="2025-12-31"[\s\S]*?<strong>132<\/strong>/)
  assert.match(html,/Reported by Coinbase[\s\S]*?datetime="2025-12-31T14:37:05Z"/)
  assert.doesNotMatch(html,/108|Delayed|verified by AgentEconomy|Latest scan incomplete/)
  assert.match(html,/<b>27<\/b> provider domains/)
  assert.match(html,/Domain scan · <time datetime="2025-12-30"/)
  assert.match(html,/7%<\/b> of listings/)
  for(const reported of [undefined,{total:-1,asOf:'2025-12-31'},{total:153,asOf:'2027-01-01'}]){
    const missing=render({reported,stale:true}).split('id="listings"')[1]
    assert.match(missing,/Unavailable[\s\S]*?<strong>—<\/strong>/)
    assert.doesNotMatch(missing,/108|Reported by Coinbase/)
  }
  const blocked=render({stale:true,reported,withheld:true,share:22})
  assert.match(blocked,/<strong>132<\/strong>/)
  assert.doesNotMatch(blocked,/<strong>108<\/strong>|class="blocks"|<b>3<\/b> provider/)
})

test('daily head and retained total use their own clock. A 72h-old domain count stays dated without concentration',()=>{
  const check={mode:'daily-v1',checkedAt:'2026-01-02T00:00:00Z'}
  const reported={total:511,asOf:'2026-01-01T23:59:00Z'}
  const html=render({check,share:21,providers:27,reported}).split('id="listings"')[1].split('</details>')[0]
  assert.match(html,/<strong>511<\/strong>/)
  assert.match(html,/27<\/b> provider domains/)
  assert.match(html,/datetime="2025-12-30"/)
  assert.doesNotMatch(html,/Top two domains|21%/)
  const retained=render({check:{...check,missingReports:1},share:21,reported})
  assert.match(retained,/Last reported by Coinbase · <time datetime="2026-01-01T23:59:00Z"/)
  assert.match(render({check}),/No current total from Coinbase/)
})
