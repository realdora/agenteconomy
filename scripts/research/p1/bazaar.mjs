// Process saved Coinbase discovery pages only. Do not fetch a listed resource.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {validDay} from '../../dune/x402-contract.mjs'

const asset='0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'
export function bazaarPage(page,day){
  assert(validDay(day))
  const {limit,offset,total}=page.pagination
  assert([limit,offset,total].every(Number.isSafeInteger) && limit>0 && offset>=0 && total>offset)
  assert.equal(page.items.length,Math.min(limit,total-offset))
  const digest=createHash('sha256').update(JSON.stringify(page)).digest('hex')
  const rows=new Map(),receivers=new Map()
  let offers=0
  for(const listing of page.items){
    const url=new URL(listing.resource)
    assert(['https:','http:'].includes(url.protocol)&&url.host)
    assert(Array.isArray(listing.accepts))
    for(const a of listing.accepts){
      if(a.network!=='eip155:8453'||a.asset?.toLowerCase()!==asset||a.scheme!=='exact')continue
      const receiver=a.payTo.toLowerCase(),host=url.host
      assert.match(receiver,/^0x[0-9a-f]{40}$/)
      assert(!/^0x0+$/.test(receiver))
      offers++
      if(!receivers.has(receiver))receivers.set(receiver,new Set())
      receivers.get(receiver).add(host)
      rows.set(host+'/'+receiver,{day,host,receiver,chainId:8453,protocol:'x402',evidence:'bazaar:sha256:'+digest})
    }
  }
  return {summary:{day,digest,offset,listings:page.items.length,catalogTotal:total,
    singlePageCoversCatalog:offset===0&&page.items.length===total,
    offers,hostReceiverPairs:rows.size,hosts:new Set([...rows.values()].map(r=>r.host)).size,
    receivers:receivers.size,sharedReceivers:[...receivers.values()].filter(s=>s.size>1).length},
    rows:[...rows.values()]}
}
