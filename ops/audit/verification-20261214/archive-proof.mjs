// Read-only, standalone so the same verifier can run over SSH stdin.
// Run in the pilot/restored root with: node --input-type=module - 2026-12-13 < archive-proof.mjs
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'

export const ids={x402Cumulative:8748138,x402Daily:8748139,x402TokenSplit:8748140,baseAgentic:8748141,x402Chains:8734676,virtualsAcp:7881007,erc8004Registry:7881124,olas:7881008}
export function archiveProof(date,root='.',repo){
  assert(/^\d{4}-\d\d-\d\d$/.test(date) && new Date(date).toISOString().slice(0,10)===date,'Invalid archive date')
  const sha=b=>createHash('sha256').update(b).digest('hex')
  const prod=resolve(root,'production')
  function read(name) {
    const file=join(prod,name)
    assert(fs.lstatSync(file).isFile() && fs.realpathSync(file)===join(fs.realpathSync(prod),name),'Unexpected archive path')
    return fs.readFileSync(file)
  }
  const raw=read('days/'+date+'.json')
  const day=JSON.parse(raw)
  assert(day.date===date && day.version===1 && day.complete===true && /^[a-f0-9]{40}$/.test(day.commit),'Incomplete manifest')
  const byName=new Map()
  for(const item of day.files){
    assert(typeof item.file==='string' && !byName.has(item.file) && !item.file.split('/').some(s=>!s||s==='..'||s==='.'),'Invalid file name')
    assert(/^[a-f0-9]{64}$/.test(item.sha256),'Invalid object hash')
    const bytes=read('objects/'+item.sha256+'.blob')
    assert(bytes.length===item.bytes && sha(bytes)===item.sha256,'Object length or hash disagrees')
    byName.set(item.file,item.sha256)
  }
  function json(name){
    assert(byName.has(name),'Missing archive member '+name)
    return JSON.parse(read('objects/'+byName.get(name)+'.blob'))
  }
  const feeds={}
  for(const name of ['data','tempo-data','web-sources','coverage-extensions','monthly-reports']){
    const file='public/'+name+'.json'
    json('source/'+file)
    feeds[name]=byName.get('source/'+file)
    if(repo)assert(sha(execFileSync('git',['-C',repo,'show',day.commit+':'+file],{maxBuffer:16777216}))===feeds[name],'Git mismatch for '+file)
  }
  const report=json('report.json'), feed=json('source/public/data.json')
  assert(report.commit===day.commit && report.date===date && report.coverageSha256===feeds['coverage-extensions'] &&
    report.sqlExecutionsStarted===0,'Report does not describe this capture')
  for(const group of [day.queries,report.queries,feed.meta?.queries])assert.deepEqual(Object.keys(group).sort(),Object.keys(ids).sort())
  for(const [name,id] of Object.entries(ids)){
    const q=day.queries[name], meta=feed.meta.queries[name]
    const file=s=>json('dune/'+name+'/'+s+'.json')
    const status=file('status'),result=file('result'),observed=file('definition-observed')
    assert.deepEqual(q,report.queries[name])
    assert(q.queryId===id && meta.queryId===id && q.executionId && q.executionId===meta.executionId && q.executedAt===meta.executedAt,'Unexpected receipt '+name)
    for(const entry of [status,result])assert(entry.execution_id===q.executionId && entry.query_id===id && entry.state==='QUERY_STATE_COMPLETED' && !entry.is_partial && !entry.error,'Unexpected result '+name)
    assert(Array.isArray(result.result?.rows) && q.rows===result.result.rows.length && q.rows===result.result.metadata?.total_row_count &&
      q.rows===status.result_metadata?.total_row_count && result.next_offset==null && !result.next_uri &&
      Date.parse(result.execution_ended_at)===Date.parse(meta.executedAt),'Inconsistent result '+name)
    assert(observed.query_id===id && sha(observed.query_sql)===q.observedSQLSha256,'Definition mismatch '+name)
  }
  return {date,commit:day.commit,capturedAt:day.capturedAt,manifestSha256:sha(raw),files:day.files.length,queries:Object.keys(ids).length,feeds}
}

if(process.argv[1]==='-' || (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url))){
  const [date,root='.',compare,repo]=process.argv.slice(2)
  const proof=archiveProof(date,root,repo)
  if(compare)assert.deepEqual(proof,JSON.parse(fs.readFileSync(compare)))
  console.log(JSON.stringify(proof,null,2))
}
