import test from 'node:test'
import assert from 'node:assert/strict'
import {citationId, reportAttribution, reportURL} from '../lib/distribution.mjs'
const canonical = 'https://agenteconomy.to/reports/2026-11'

test('five month-specific channels round trip without reader data',()=>{
  for (const [action,channel] of Object.entries({copy_link:'copy',copy_post:'post',native:'native',x_intent:'x',linkedin_intent:'linkedin'})){
    const url = reportURL(canonical+'?personal=ignored','2026-11',action)
    assert(!url.includes('personal'))
    assert.deepEqual(reportAttribution(url), {ae_content:'report_2026-11',ae_channel:channel})
    for (const bad of [canonical,url+'&utm_source=copy',url.replace('source='+channel,'source=untrusted'),url.replace('content=2026-11','content=2026-10'),url.replace('/reports/', '/stats/'),url.replace('ae_report','something')])
      assert.equal(reportAttribution(bad),undefined)
  }
  assert.throws(()=>reportURL(canonical,'2026-10','copy_link'))
  assert.throws(()=>reportURL(canonical,'2026-11','open'))
})
test('citation keys are bounded and do not contain query input',()=>{
  assert.equal(citationId('/reports/2026-11'),'report_2026-11')
  assert.equal(citationId('/learn/how-x402-works'),'learn_how-x402-works')
  assert.equal(citationId('/stats/?q=abc'),'other')
})
