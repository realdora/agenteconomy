// Run only against the trusted Dec 12 restore. No credentials or external calls.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const input=path.resolve(process.argv[2])
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'mini-test-'))
const pilot=path.join(tmp,'pilot'), prod=path.join(pilot,'production')
const moduleAt=f=>import(pathToFileURL(path.join(pilot,f+'.mjs')))
const patch=fileURLToPath(new URL('./mini-coverage.patch',import.meta.url))
const ref='9c3e55403e12a9685892ef9d06ad9bc4ddc56ee4'
const read=f=>JSON.parse(fs.readFileSync(f))
try{
  fs.cpSync(input,pilot,{recursive:true})
  execFileSync('git',['apply','--check',patch],{cwd:pilot})
  execFileSync('git',['apply',patch],{cwd:pilot})
  const {sourceSnapshot}=await moduleAt('production/daily')
  const {collect}=await moduleAt('production/collect')
  const {validateDay,get,productionBackupFiles,MAX_BYTES}=await moduleAt('production/store')
  const {createBackup,restoreBackup}=await moduleAt('backup')
  const {extractDay}=await moduleAt('production/restore')
  const size=()=>productionBackupFiles(pilot).reduce((n,f)=>n+f.bytes.length,0)
  const before=size()
  const snapshot=sourceSnapshot(prod,{localRepo:process.cwd(),ref})
  const key='public/coverage-extensions.json'
  const original=execFileSync('git',['show',ref+':'+key])
  assert.deepEqual(snapshot.sourceFiles[key],original)
  const fixture=validateDay(prod,read(path.join(prod,'days/2026-12-12.json')))
  const routes=new Map()
  for(const [name,q] of Object.entries(fixture.queries)){
    const row=type=>JSON.parse(get(prod,fixture.files.find(f=>f.file==='dune/'+name+'/'+type+'.json')))
    routes.set('/query/'+q.queryId,row('definition-observed'))
    routes.set('/execution/'+q.executionId+'/status',row('status'))
    routes.set('/execution/'+q.executionId+'/results?limit=10000',row('result'))
  }
  let reads=0
  const api=async route=>{assert(routes.has(route));reads++;return routes.get(route)}
  // Synthetic date exists only in this temporary copy.
  const date='2026-12-13'
  const args={...snapshot,api,date,now:new Date(date+'T10:00:00Z')}
  const without={...snapshot.sourceFiles}
  delete without[key]
  await assert.rejects(collect(prod,{...args,sourceFiles:without}),/Missing coverage extension feed/)
  await assert.rejects(collect(prod,{...args,sourceFiles:{...without,[key]:Buffer.from('{}')}}),/Invalid coverage extension snapshot/)
  assert.equal(reads,0)
  const day=await collect(prod,args)
  assert.equal(reads,24)
  const after=size()
  const coverage=day.files.find(f=>f.file==='source/'+key)
  assert(coverage)
  assert.throws(()=>validateDay(prod,{...day,files:day.files.filter(f=>f!==coverage)}),/Coverage extension/)
  const backup=path.join(tmp,'backup'),restored=path.join(tmp,'restore'),dest=path.join(tmp,'export')
  const bundle=createBackup(pilot,backup)
  const check=restoreBackup(backup,restored)
  assert(check.checksumsVerified)
  const result=extractDay(path.join(restored,'production'),date,dest)
  assert.deepEqual(fs.readFileSync(path.join(dest,'source',key)),original)
  assert.throws(()=>extractDay(path.join(restored,'production'),date,dest),/must not exist/)
  fs.appendFileSync(path.join(backup,'production/objects',coverage.sha256+'.blob'),'x')
  assert.throws(()=>restoreBackup(backup,path.join(tmp,'bad')),/checksum mismatch/)
  assert(!fs.existsSync(path.join(tmp,'bad')))
  console.log(JSON.stringify({fixture:'Offline replay in temporary copy only',ref,priorDays:fs.readdirSync(path.join(input,'production/days')).length,sourceFiles:Object.keys(snapshot.sourceFiles).length,invalidFeedRejectedBeforeRequests:true,localResponses:reads,queries:result.queriesVerified,coverage,productionBytesBefore:before,productionBytesAfter:after,productionLimit:MAX_BYTES,bundleFiles:bundle.files.length,bundleBytes:bundle.bytes,verified:true,missingRejected:true,corruptionRejected:true,overwriteRejected:true},null,2))
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
