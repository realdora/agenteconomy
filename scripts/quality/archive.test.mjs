import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {checkPair} from '../../ops/audit/check-pair.mjs'
import {ids} from '../../ops/audit/verification-20261214/archive-proof.mjs'
const day='2026-12-13'
const hash=b=>createHash('sha256').update(b).digest('hex')
function tree(t,mode='ok'){
  const dir=mkdtempSync(join(tmpdir(),'ae-archive-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const root=join(dir,'production')
  for(const name of ['objects','days'])mkdirSync(join(root,name),{recursive:true})
  const files=[],queries={},commit='f'.repeat(40)
  function put(file,obj){
    const b=Buffer.from(JSON.stringify(obj)),sha256=hash(b)
    files.push({file,sha256,bytes:b.length})
    writeFileSync(join(root,'objects',sha256+'.blob'),mode==='damage'?'bad':b)
    return sha256
  }
  for(const [key,id] of Object.entries(ids)){
    const sql='SELECT 1',executedAt=day+'T00:01:00Z'
    queries[key]={executionId:key,queryId:id,executedAt,rows:1,observedSQLSha256:hash(sql)}
    const base='dune/'+key+'/'
    const envelope={execution_id:key,query_id:id,state:'QUERY_STATE_COMPLETED',execution_ended_at:executedAt}
    const metadata={total_row_count:1}
    put(base+'definition-observed.json',{query_id:id,query_sql:sql})
    put(base+'status.json',{...envelope,result_metadata:metadata})
    if(mode!=='missing'||key!=='olas')put(base+'result.json',{...envelope,execution_id:mode==='wrong'?'other':key,is_partial:mode==='partial',result:{rows:[{}],metadata}})
  }
  put('source/public/data.json',{meta:{queries}})
  for(const key of ['web-sources','tempo-data','monthly-reports'])put('source/public/'+key+'.json',{key,changed:mode==='different'})
  const coverageSha256=mode==='extension'?null:put('source/public/coverage-extensions.json',{})
  put('report.json',{date:day,commit,queries,coverageSha256,sqlExecutionsStarted:0})
  writeFileSync(join(root,'days',day+'.json'),JSON.stringify({date:day,commit,files,queries,version:1,complete:true}))
  return dir
}
test('archive ranges check both endpoints even when both trees lack the last day',t=>{
  const a=tree(t),b=tree(t)
  assert.equal(checkPair(a,b,day,day).matched,1)
  assert.equal(checkPair(a,b,day,'2026-12-14').errors.length,2)
  assert.throws(()=>checkPair(a,a,day,day),/separate/)
  assert.throws(()=>checkPair(a,b,'2026-12-12',day),/inclusive/)
})
test('paired receipts reject missing, incomplete, misattributed and altered archives',t=>{
  const a=tree(t)
  for(const mode of ['damage','missing','partial','wrong','different','extension']){
    const result=checkPair(a,tree(t,mode),day,day)
    assert.equal(result.errors.length,1,mode)
    assert.equal(result.matched,0)
  }
})
