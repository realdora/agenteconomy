import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {compare,pairs} from './card.mjs'
import {transition} from './notify.mjs'

const approved=JSON.parse(readFileSync(new URL('./approved.sha256.json',import.meta.url)))
const mail={ALERT_TO:'test@example.invalid',ALERT_FROM:'test@example.invalid',RESEND_API_KEY:'fake',GITHUB_RUN_ID:'1234'}
test('all 11 routes are fixed independent hashes',()=>{
  assert.equal(pairs.length-3,11)
  const hashes=[...Object.values(approved.USDC),...Object.values(approved.USDT),approved.Wallet]
  assert.equal(hashes.length,11)
  assert.equal(new Set(hashes).size,4)
  assert(hashes.every(h=>/^[0-9a-f]{64}$/.test(h)))
  assert(!approved.USDC.Tron&&!approved.USDT.Base)
  assert(!hashes.slice(0,-1).includes(approved.Wallet))
})
test('clipboard, QR and text reject substitutions and duplicate payloads',()=>{
  const digest=createHash('sha256').update('expected').digest('hex')
  for(const kind of ['display','qr','copy']){
    compare(['expected'],digest,kind,'Wallet')
    for(const input of [[],['wrong'],['expected '],['expected','expected']])
      assert.throws(()=>compare(input,digest,kind,'Wallet'),{code:kind+'-1'})
  }
})
test('notify once per incident, again after recovery, no address or untrusted text in email',async()=>{
  const messages=[]
  async function send(url,r){
    assert.equal(url,'https://api.resend.com/emails')
    assert.deepEqual(JSON.parse(r.body).to,[mail.ALERT_TO])
    assert(!/0x|malicious/.test(r.body))
    messages.push(r)
    return Response.json({id:'simulated'})
  }
  let previous=''
  for(const [code,n] of [['ok',0],['copy-1',1],['copy-1',1],['ok',1],['copy-1',2],['malicious',3],['',3]]){
    const state=await transition(previous,code,mail,send)
    previous=state.code
    assert.equal(messages.length,n)
  }
  assert.equal(previous,'runner-0')
  const firstIncident=JSON.parse(messages[0].body)
  const interruption=JSON.parse(messages[2].body)
  assert.match(firstIncident.subject,/立即核对/)
  assert.match(interruption.subject,/巡检未完成/)
  assert.notEqual(firstIncident.subject,interruption.subject)
  await assert.rejects(transition('ok','qr-1',mail,async()=>Response.json({}, {status:503})))
  await assert.rejects(transition('ok','qr-1',{},()=>assert.fail()))
})
test('workflow is separate, weeklies are opt-in and only the report job uses email secrets',()=>{
  const workflow=readFileSync(new URL('../../.github/workflows/creator-monitor.yml',import.meta.url),'utf8')
  const [probe,report]=workflow.split('\n  report:')
  assert(!/secrets\.|contents: write/.test(probe))
  assert(!/write-all|: write|DUNE_|VERCEL_|git push|workflow_run:|pull_request/.test(workflow))
  assert.match(workflow,/0 10 \* \* 1/)
  assert.match(workflow,/timezone: Europe\/Madrid/)
  assert.match(report,/event_name == 'schedule'/)
  assert.match(report,/CREATOR_MONITOR_ENABLED/)
  assert.equal((report.match(/secrets\.DATA_MONITOR_/g)||[]).length,3)
})
