import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fetchFeed} from '../lib/feed-fetch.ts'
import {feedHandler} from '../lib/serve-feed.mjs'

test('only the production web source is tagged, including its JSON mirror',async t=>{
  const origin='https://dashboard.agenteconomy.to/'
  const requests=[]
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    requests.push(options.next)
    return Response.json({schema:1,x402:{}})
  })
  await fetchFeed(origin+'web-sources.json')
  await fetchFeed(origin+'web-sources.json',60)
  await fetchFeed(origin+'data.json')
  await fetchFeed('https://unrelated.invalid/web-sources.json')
  assert.deepEqual(requests,[{revalidate:300,tags:['ae-web-sources']},{revalidate:60,tags:['ae-web-sources']},
    {revalidate:3600},{revalidate:3600}])
  for(const name of ['web-sources.json','data.json']){
    const response=await feedHandler(name)(new Request('https://agenteconomy.to/'+name))
    assert.equal(response.status,200)
    assert.equal(response.headers.get('Vercel-Cache-Tag'),name==='web-sources.json'?'ae-web-sources':null)
  }
})
