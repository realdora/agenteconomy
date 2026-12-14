// Check the dated receipt independently. The 10:01 capture predates the
// shifted boundary check. Never fill gaps by synthesizing a fresh response.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {urlDigest} from '../../../scripts/quality/web-catalog.mjs'

const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)))
const {result,pages}=read('bazaar.json')
const {earlier,imported}=read('bazaar-comparison.json')
const [folder,other]=process.argv.slice(2)
assert.ok(folder,'Pass the local response directory')
const sha=value=>createHash('sha256').update(value).digest('hex')
const urls=[],hashes=[],positions=new Map(),hosts=new Map()
const duplicates=[]
assert.equal(pages.length,56)
for(const [i,page] of pages.entries()){
  const [limit,offset]=page.key.split('-').map(Number)
  assert.equal(page.key,i<51?'1000-'+i*1000:'100-'+[49900,50000,50700,50800,0][i-51])
  const raw=readFileSync(join(folder,page.key+'.json'))
  assert.equal(sha(raw),page.sha256)
  const {pagination,items}=JSON.parse(raw)
  assert.deepEqual(pagination,{total:result.reportedTotal,offset,limit})
  assert.equal(page.reported,pagination.total)
  assert.equal(items.length,page.count)
  assert.equal(items.length,Math.max(0,Math.min(limit,pagination.total-offset)))
  const ids=items.map(x=>sha(JSON.stringify(x)))
  if(limit===100){
    assert.deepEqual(ids,hashes.slice(offset,offset+100))
    continue
  }
  assert.equal(offset,urls.length)
  for(const [j,item] of items.entries()){
    const url=item.resource || item.resourceUrl || item.url
    const host=new URL(url).host, index=urls.length
    if(positions.has(url)){
      const prev=positions.get(url)
      assert.equal(hashes[prev],ids[j])
      duplicates.push({positions:[prev+1,index+1],host,urlHash:sha(url),same:true,hash:ids[j]})
    }else{
      positions.set(url,index)
      hosts.set(host,(hosts.get(host)||0)+1)
    }
    urls.push(url)
    hashes.push(ids[j])
  }
}
assert.deepEqual(duplicates,earlier.repeatExamples)
assert.equal(duplicates.length,result.duplicateListings)
assert.equal(urls.length,result.returnedListings)
assert.equal(positions.size,result.totalListings)
assert.equal(hosts.size,result.uniqueProviders)
const largest=[...hosts.values()].sort((a,b)=>b-a)
assert.equal(Math.round((largest[0]+largest[1])*100/positions.size),result.top2ListingSharePct)
assert.equal(urlDigest(urls),earlier.rawHash)
assert.equal(urlDigest(positions.keys()),earlier.uniqueHash)
assert.notEqual(earlier.rawHash,imported.sha256)
console.log({returned:urls.length,distinct:positions.size,hosts:hosts.size,requests:pages.length,repeat:duplicates[0].positions})
if(other){
  // Optional JSON array of the original URLs. Verify its digest before
  // attributing any set difference. Emit counts only, never raw URLs.
  const values=JSON.parse(readFileSync(other))
  assert.ok(Array.isArray(values) && values.every(x=>typeof x==='string'))
  const reference=new Set(values)
  assert.equal(reference.size,imported.reportedDistinct)
  assert.equal(values.length,reference.size)
  assert.equal(urlDigest(reference),imported.sha256)
  console.log({onlyInImported:values.filter(v=>!positions.has(v)).length,
    onlyInCapture:[...positions.keys()].filter(v=>!reference.has(v)).length})
}
