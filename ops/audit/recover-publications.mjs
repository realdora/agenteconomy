// Rebuild a separate publication archive. Never writes to production/days or calls Dune.
import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const [root,out]=process.argv.slice(2).map(p=>path.resolve(p))
assert(root && out && !fs.existsSync(out) && !out.startsWith(root+'/'))
const {validateDay,get,validateResult}=await import(pathToFileURL(path.join(root,'store.mjs')))
const pin='9c3e55403e12a9685892ef9d06ad9bc4ddc56ee4'
const git=(...args)=>execFileSync('git',args,{maxBuffer:12*1024**2})
const hash=b=>createHash('sha256').update(b).digest('hex')
const paths=['data','tempo-data','web-sources','monthly-reports','coverage-extensions'].map(x=>'public/'+x+'.json')
const latest=new Map()
for(const line of git('log','--first-parent','--format=%ct %H',pin,'--','public/data.json').toString().trim().split('\n')){
  const [stamp,commit]=line.split(' ')
  const date=new Date(Number(stamp)*1000).toISOString().slice(0,10)
  if(!latest.has(date))latest.set(date,commit)
}
const days=new Set(),ids=new Map()
for(const name of fs.readdirSync(path.join(root,'days')).filter(f=>/^2026-\d\d-\d\d\.json$/.test(f))){
  const d=validateDay(root,JSON.parse(fs.readFileSync(path.join(root,'days',name))))
  assert.equal(name,d.date+'.json')
  days.add(d.date)
  for(const [key,q] of Object.entries(d.queries)){
    const ref=type=>d.files.find(f=>f.file==='dune/'+key+'/'+type+'.json')
    ids.set(q.executionId,{key,date:d.date,status:ref('status'),result:ref('result')})
  }
}
const gaps=[],missing=new Set(),matched=new Set()
fs.mkdirSync(out,{mode:0o700})
const store=(file,b)=>{
  const dest=path.join(out,file)
  fs.mkdirSync(path.dirname(dest),{recursive:true,mode:0o700})
  fs.writeFileSync(dest,b,{mode:0o600,flag:'wx'})
  assert.equal(hash(fs.readFileSync(dest)),hash(b))
  return {file,bytes:b.length,sha256:hash(b)}
}
for(let t=Date.parse('2026-09-16');t<=Date.parse('2026-12-12');t+=86400000){
  const date=new Date(t).toISOString().slice(0,10)
  if(days.has(date))continue
  const commit=latest.get(date)
  assert(commit,'Missing Git revision '+date)
  const files=[],queries=[]
  const names=git('ls-tree','-r','--name-only',commit,'--',...paths).toString().trim().split('\n')
  for(const file of names){
    assert(paths.includes(file))
    const b=git('show',commit+':'+file)
    const parsed=JSON.parse(b)
    files.push({...store(date+'/'+file,b),updatedAt:parsed.updatedAt})
    if(file!=='public/data.json')continue
    for(const [key,meta] of Object.entries(parsed.meta.queries)){
      const id=meta.executionId
      assert.match(id,/^[A-Z0-9]{26}$/)
      const found=ids.get(id)
      const q={key,id,queryId:meta.queryId,executedAt:meta.executedAt,rawAvailable:!!found}
      if(found){
        assert.equal(found.key,key)
        const status=get(root,found.status),result=get(root,found.result)
        validateResult(meta,JSON.parse(status),JSON.parse(result))
        q.observedIn=found.date
        q.status=store(date+'/matched/'+key+'/status.json',status)
        q.result=store(date+'/matched/'+key+'/result.json',result)
        matched.add(id)
      }else missing.add(id)
      queries.push(q)
    }
  }
  assert(files.length>=3 && queries.length)
  gaps.push({date,commit,files,queries})
}
const refs=gaps.flatMap(d=>d.queries)
const stale=gaps.filter(d=>d.files.find(f=>f.file.endsWith('/data.json')).updatedAt.slice(0,10)<d.date).map(d=>d.date)
const summary={stale,publicationDays:gaps.length,files:gaps.flatMap(d=>d.files).length,extensions:gaps.filter(d=>d.files.some(f=>f.file.endsWith('/coverage-extensions.json'))).length,refs:refs.length,matchedRefs:refs.filter(q=>q.rawAvailable).length,distinctMatched:matched.size,distinctMissing:missing.size,allResultsMatched:gaps.filter(d=>d.queries.every(q=>q.rawAvailable)).map(d=>d.date)}
store('index.json',JSON.stringify({scope:'Git publication recovery only. Matches reference separately preserved execution results. No historical SQL or production day is reconstructed.',pin,summary,gaps},null,2)+'\n')
console.log(summary)
