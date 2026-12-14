// Pass a directory of saved limit-offset.json HTTP bodies. Never use live HTTP.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {collectCatalog} from '../../../scripts/quality/web-catalog.mjs'

const {result,pages}=JSON.parse(readFileSync(new URL('bazaar.json',import.meta.url)))
const folder=process.argv[2]
assert.ok(folder,'Pass the local response directory')
let index=0
const received=await collectCatalog({
  clock:()=>Date.parse(result.asOf),
  wait:async()=>{},
  request:async url=>{
    const params=new URL(url).searchParams
    const key=params.get('limit')+'-'+params.get('offset')
    assert.match(key,/^\d+-\d+$/)
    const page=pages[index++]
    assert.equal(page.key,key)
    const blob=readFileSync(join(folder,key+'.json'))
    assert.equal(createHash('sha256').update(blob).digest('hex'),page.sha256)
    const data=JSON.parse(blob)
    assert.equal(data.pagination.total,page.reported)
    assert.equal(data.items.length,page.count)
    return Response.json(data)
  }
})
assert.equal(index,pages.length)
assert.deepEqual(received,result)
console.log({returned:received.returnedListings,counted:received.totalListings,hosts:received.uniqueProviders,requests:index})
