import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const root=path.resolve(process.argv[2]),out=path.resolve(process.argv[3])
const {get,validateDay}=await import(pathToFileURL(path.join(root,'store.mjs')))
const index=JSON.parse(fs.readFileSync(path.join(out,'index.json')))
const byDay=new Map(),unmatched=new Map()
for(const file of fs.readdirSync(path.join(root,'days')).filter(f=>f.endsWith('.json')).sort()){
  const d=validateDay(root,JSON.parse(fs.readFileSync(path.join(root,'days',file))))
  const rows=JSON.parse(get(root,d.files.find(f=>f.file==='dune/x402Daily/result.json'))).result.rows
  const sums=new Map()
  for(const r of rows){
    const date=r.period.slice(0,10)
    if(date>=d.queries.x402Daily.executedAt.slice(0,10))continue
    assert(Number.isSafeInteger(+r.txs)&&+r.txs>=0)
    sums.set(date,(sums.get(date)||0)+Number(r.txs))
  }
  for(const [date,count] of sums){
    if(!byDay.has(date))byDay.set(date,[])
    byDay.get(date).push({archive:d.date,count})
  }
}
assert.match(index.pin,/^[0-9a-f]{40}$/)
const historical='5a52f7fbef3816579d897064cb3dbf3df5df5ec3'
const series=pin=>new Map(JSON.parse(execFileSync('git',['show',pin+':public/data.json'])).x402.daily.map(r=>[r.day,r.txs]))
const published=series(index.pin),prior=series(historical)
const overlap=index.gaps.map(d=>{
  for(const q of d.queries)if(!q.rawAvailable)unmatched.set(q.id,q.key)
  const ref=d.files.find(f=>f.file===d.date+'/public/data.json')
  const b=fs.readFileSync(path.join(out,d.date,'public/data.json'))
  assert.equal(createHash('sha256').update(b).digest('hex'),ref.sha256)
  return {date:d.date,commit:d.commit,updatedAt:ref.updatedAt,matched:d.queries.filter(q=>q.rawAvailable).length,
    seriesCommit:published.has(d.date)?index.pin:historical,published:published.get(d.date)??prior.get(d.date)??null,observations:byDay.get(d.date)??[]}
})
const missingByQuery=Object.fromEntries(Object.entries(Object.groupBy([...unmatched.values()],k=>k)).map(([k,v])=>[k,v.length]))
const withOverlap=overlap.filter(x=>x.observations.length)
console.log(JSON.stringify({summary:index.summary,missingByQuery,overlappingDates:withOverlap.length,unavailable:overlap.filter(x=>x.published===null).map(x=>x.date),publishedMismatches:withOverlap.filter(x=>x.published!==null&&x.observations.some(o=>o.count!==x.published)).map(x=>x.date),conflictingDates:withOverlap.filter(x=>new Set(x.observations.map(o=>o.count)).size>1).map(x=>x.date),overlap},null,2))
