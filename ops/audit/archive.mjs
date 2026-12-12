// Run from the dashboard repo, passing a local restored production directory.
// Reads manifests/blobs only. Git references are evidence, not replacement archives.
import { readFileSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { addDays } from '../../scripts/coverage/lib.mjs'
const root=process.argv[2]
const read=f=>readFileSync(join(root,f))
const hash=b=>createHash('sha256').update(b).digest('hex')
const files=readdirSync(join(root,'days')).filter(f=>/^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort()
if(!files.length) throw Error('Empty production archive')
const dates=new Set(), extensions=[]
let dailyComparisons=0
const dailyMismatches=[]
for(const file of files) {
  const d=JSON.parse(read('days/'+file))
  if(!d.complete || d.date+'.json'!==file || !d.files.length) throw Error('Invalid manifest '+file)
  const paths=new Set()
  let published, daily
  for(const item of d.files){
    if(!/^[a-f0-9]{64}$/.test(item.sha256)||paths.has(item.file)) throw Error('Bad reference')
    const b=read('objects/'+item.sha256+'.blob')
    if(hash(b)!==item.sha256 || b.length!==item.bytes) throw Error('Checksum mismatch '+file)
    if(item.file==='source/public/data.json') published=JSON.parse(b).x402.daily
    if(item.file==='dune/x402Daily/result.json') daily=JSON.parse(b).result.rows
    paths.add(item.file)
  }
  for(const k of ['data','tempo-data','web-sources']) if(!paths.has('source/public/'+k+'.json')) throw Error('Missing '+k)
  if(paths.has('source/public/coverage-extensions.json')) extensions.push(d.date)
  // Windows can overlap across captures. Count comparisons, not unique days.
  if(!daily?.length || !published?.length) throw Error('Missing x402 input '+file)
  const totals=new Map()
  for(const row of daily){
    const key=row.period.slice(0,10), n=Number(row.txs)
    if(!/^\d+$/.test(String(row.txs)) || !Number.isSafeInteger(n)) throw Error('Invalid count '+file)
    totals.set(key,(totals.get(key)||0)+n)
  }
  for(const row of published){
    if(!totals.has(row.day))continue
    dailyComparisons++
    if(row.txs!==totals.get(row.day)) dailyMismatches.push({capture:d.date,day:row.day,published:row.txs,raw:totals.get(row.day)})
  }
  dates.add(d.date)
}
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'})
const history=path=>git('log','--format=%ct %H','--',path).trim().split('\n').filter(Boolean).map(line=>{
  const [stamp,commit]=line.split(' ')
  return {date:new Date(Number(stamp)*1000).toISOString().slice(0,10),commit}
})
const published=history('public/data.json'), ext=history('public/coverage-extensions.json')
const start=files[0].slice(0,10), end=files.at(-1).slice(0,10), gaps=[]
for(let date=start;date<=end;date=addDays(date,1)){
  if(dates.has(date)) continue
  const commit=published.find(r=>r.date===date)?.commit
  const available={}
  if(commit) for(const key of ['data','web-sources','tempo-data']){
    const b=git('show',commit+':public/'+key+'.json')
    available[key]={sha256:hash(b),updatedAt:JSON.parse(b).updatedAt}
  }
  gaps.push({date,commit,available})
}
console.log(JSON.stringify({start,end,verified:dates.size,dailyComparisons,dailyMismatches,extensions:extensions.length,gaps,extensionGitDates:new Set(ext.map(r=>r.date)).size},null,2))
if(!dailyComparisons || dailyMismatches.length) process.exitCode=1
