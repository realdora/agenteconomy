import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse} from 'yaml'
import {Parser,Lexer,Evaluator,data} from '@actions/expressions'
import {normalize} from './notify.mjs'
import {codes} from './card.mjs'

// Evaluate the actual workflow expressions, including missing step outputs.
const yaml=readFileSync(new URL('../../.github/workflows/creator-monitor.yml',import.meta.url),'utf8')
const {jobs}=parse(yaml)
const github={repository:'realdora/agenteconomy',ref:'refs/heads/main',event_name:'schedule'}
const base={github,vars:{CREATOR_MONITOR_ENABLED:'1'}}
function evaluate(source,context,cancel=false) {
  const expr=source.trim().replace(/^\$\{\{\s*|\s*\}\}$/g,'')
  const cancelled={name:'cancelled',minArgs:0,maxArgs:0,call:()=>new data.BooleanData(cancel)}
  const parsed=new Parser(new Lexer(expr).lex().tokens,Object.keys(context),[cancelled]).parse()
  const ctx=JSON.parse(JSON.stringify(context),data.reviver)
  return new Evaluator(parsed,ctx,new Map([['cancelled',cancelled]])).evaluate().coerceString()
}
const verdict=jobs.report.steps.find(s=>s.env?.RESULT).env.RESULT
const first=(code,result='success')=>({probe:{result,outputs:{code}}})
const runRetry=needs=>evaluate(jobs.retry.if,{...base,needs})==='true'

test('only the owner can run a dry check and the weekly gate remains on main',()=>{
  assert.equal(evaluate(jobs.probe.if,base),'true')
  assert.equal(evaluate(jobs.probe.if,{...base,vars:{}}),'false')
  const manual={github:{...github,event_name:'workflow_dispatch',actor:'realdora',triggering_actor:'realdora'},
    vars:{},needs:{...first('ok'),retry:{result:'skipped',outputs:{}}}}
  assert.equal(evaluate(jobs.probe.if,manual),'true')
  assert.equal(evaluate(jobs.report.if,manual),'false')
  assert.equal(evaluate(jobs['manual-result'].if,manual),'true')
  assert.equal(jobs['manual-result'].steps[0].env.RESULT,verdict)
  for(const override of [{actor:'other'},{triggering_actor:'other'},{ref:'refs/heads/dev'},{repository:'fork/example'}])
    assert.equal(evaluate(jobs.probe.if,{...manual,github:{...manual.github,...override}}),'false')
  assert.equal(runRetry(first(undefined,'skipped')),false)
  assert.equal(evaluate(jobs.retry.if,{...base,needs:first(undefined)},true),'false')
})

test('a completed check or any card incident goes straight to the final verdict',()=>{
  for(const code of ['ok',...codes.filter(c=>!c.startsWith('unavailable-')&&!c.startsWith('runner-'))]){
    const needs={...first(code),retry:{result:'skipped',outputs:{}}}
    assert.equal(runRetry(needs),false,code)
    assert.equal(evaluate(jobs.report.if,{...base,needs}),'true')
    assert.equal(evaluate(verdict,{needs}),code)
  }
})

test('a missing runner, failed setup or transient outage gets one fresh Linux job',()=>{
  assert.deepEqual(Object.keys(jobs),['probe','retry','manual-result','report'])
  assert.equal(jobs.probe['continue-on-error'],true)
  assert.equal(jobs.retry.needs,'probe')
  assert.deepEqual(jobs.retry.steps,jobs.probe.steps)
  assert.deepEqual(jobs.retry.outputs,jobs.probe.outputs)
  for(const job of Object.values(jobs))assert.equal(job['runs-on'],'ubuntu-24.04')
  const pause=jobs.retry.steps[0]
  assert.equal(pause.run,'sleep 60')
  for(const job of ['probe','retry'])assert.equal(evaluate(pause.if,{github:{job}}),String(job==='retry'))
  for(const attempt of [first(undefined,'cancelled'),first(undefined,'failure'),first(undefined),first('runner-0'),first('unavailable-0')]){
    assert(runRetry(attempt))
    for(const [result,code,expected] of [
      ['success','ok','ok'],['success','qr-1','qr-1'],['success','unavailable-0','unavailable-0'],
      ['cancelled',undefined,'runner-0'],['failure',undefined,'runner-0']
    ]){
      const needs={...attempt,retry:{result,outputs:{code}}}
      assert.equal(evaluate(jobs.report.if,{...base,needs}),'true')
      assert.equal(normalize(evaluate(verdict,{needs})),expected)
    }
  }
})
