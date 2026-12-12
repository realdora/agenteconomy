// Offline only. Every input series must specify the complete UTC days it covers.
// No account linkage across chains, no conversion of token movements to sales.
import assert from 'node:assert/strict'
import {addDays} from '../../coverage/lib.mjs'
import {validDay,validCount} from '../../dune/x402-contract.mjs'

const rate=(n,d)=>d?{numerator:n,denominator:d,pct:n/d*100}:null
const amount=n=>{assert.match(n,/^[1-9][0-9]*$/);return BigInt(n)}
const addr=a=>{assert.match(a,/^0x[0-9a-f]{40}$/);assert.notEqual(a,'0x'+'0'.repeat(40))}
function unique(values){
  assert.equal(new Set(values).size,values.length,'Duplicate input key')
}
function evidence(r){
  assert(typeof r.evidence==='string' && r.evidence.trim(),'Missing evidence')
}

// Both input and result amounts use micro-USDC. Preserve half units in even medians.
export function transfers(rows){
  const payers=new Set(),received=new Map(),pairs=new Map(),amounts=[]
  unique(rows.map(r=>r.hash))
  for(const r of rows){
    assert.equal(r.chainId,8453)
    assert.match(r.hash,/^0x[0-9a-f]{64}$/)
    assert(validDay(r.day))
    addr(r.src);addr(r.dst);assert.notEqual(r.src,r.dst)
    const n=amount(r.microUSDC)
    payers.add(r.src)
    received.set(r.dst,(received.get(r.dst)??0n)+n)
    const key=r.src+'/'+r.dst
    if(!pairs.has(key)) pairs.set(key,new Set())
    pairs.get(key).add(r.day)
    amounts.push(n)
  }
  const desc=(a,b)=>a>b?-1:a<b?1:0
  amounts.sort(desc)
  const n=amounts.length,twice=n?amounts[Math.floor(n/2)]+amounts[Math.floor((n-1)/2)]:0n
  const sum=ns=>ns.reduce((s,n)=>s+n,0n)
  const top=sum([...received.values()].sort(desc).slice(0,10))
  return {senders:payers.size,receivers:received.size,
    repeatPairs:rate([...pairs.values()].filter(s=>s.size>=2).length,pairs.size),
    medianMicroUSDC:n?String(twice/2n)+(twice%2n?'.5':''):null,
    top10ReceiverShare:n?{topMicroUSDC:String(top),totalMicroUSDC:String(sum(amounts))}:null}
}

// No inference from account reuse. A receiver must resolve to one host on
// the settlement day. Observations must be explicit, not forward-filled.
function hostIndex(rows){
  const byDay=new Map(),protocols=new Map()
  for(const r of rows){
    evidence(r)
    assert.equal(new URL('https://'+r.host).host,r.host)
    assert(['x402','mpp'].includes(r.protocol))
    if(!protocols.has(r.host)) protocols.set(r.host,new Set())
    protocols.get(r.host).add(r.protocol)
    if(r.protocol!=='x402'||r.chainId!==8453) continue
    addr(r.receiver)
    const key=r.day+'/'+r.receiver
    if(!byDay.has(key)) byDay.set(key,new Set())
    byDay.get(key).add(r.host)
  }
  return {byDay,cross:rate([...protocols.values()].filter(p=>p.size>1).length,protocols.size)}
}

export function metrics({end,asOf,payments,hosts,registrations,inference,jobs}){
  assert(validDay(end)&&validDay(asOf)&&end<asOf,'Expected complete UTC days')
  const start=addDays(end,-29)
  function read(series,from=start,to=end){
    if(!series)return null
    evidence(series)
    const days=new Set(series.days)
    unique(series.days)
    assert(series.days.every(d=>validDay(d)&&d<asOf))
    for(let d=from;d<=to;d=addDays(d,1))if(!days.has(d))return null
    assert(series.rows.every(r=>days.has(r.day)))
    return series.rows.filter(r=>r.day>=from&&r.day<=to)
  }
  const out={start,end,activePayingWallets:null,activeSellers:null,repeatPurchaseRate:null,
    paidServiceHosts:null,medianPaymentMicroUSDC:null,completedAgentJobs:null,
    revenueConcentration:null,agentActivationRate:null,agentApplicationInferenceTokens:null,
    crossProtocolAdoption:null}
  const settlement=read(payments),logs=read(jobs),apps=read(inference)
  // One directory's observation days cannot certify the other. A complete
  // x402 directory alone still supports same-day Base receiver matching.
  const x402=read(hosts?.x402),mpp=read(hosts?.mpp)
  if(x402) assert(x402.every(r=>r.protocol==='x402'))
  if(mpp) assert(mpp.every(r=>r.protocol==='mpp'))
  const index=x402 && hostIndex([...x402,...(mpp||[])])
  if(index && mpp) out.crossProtocolAdoption=index.cross
  if(settlement){
    for(const r of settlement){
      evidence(r)
      assert.equal(r.classification,'verified-x402-sale')
      assert.equal(r.asset,'USDC')
    }
    const s=transfers(settlement)
    out.activePayingWallets=s.senders
    out.activeSellers=s.receivers
    out.repeatPurchaseRate=s.repeatPairs
    out.medianPaymentMicroUSDC=s.medianMicroUSDC
    out.revenueConcentration=s.top10ReceiverShare
    if(index){
      const paid=new Set()
      let ambiguous=0,unmatched=0
      for(const r of settlement){
        const matches=index.byDay.get(r.day+'/'+r.dst)
        if(!matches) unmatched++
        else if(matches.size>1) ambiguous++
        else paid.add([...matches][0])
      }
      out.paidServiceHosts={confirmed:paid.size,ambiguous,unmatched}
    }
  }
  if(logs){
    unique(logs.map(r=>r.day+'/'+r.chain))
    assert(logs.every(r=>['base','arc','robinhood'].includes(r.chain)&&validCount(r.completed)))
    out.completedAgentJobs=logs.reduce((n,r)=>n+r.completed,0)
    assert(validCount(out.completedAgentJobs))
  }
  // 30 registration dates, each with a full 30 UTC days of follow-up including day zero.
  const cohort=read(registrations,addDays(start,-29),start)
  if(cohort && registrations.feedbackThrough===end){
    unique(cohort.map(r=>r.agent))
    for(const r of cohort){
      evidence(r)
      assert(typeof r.agent==='string' && r.agent.trim() && Array.isArray(r.liveFeedbackDays))
      assert(r.liveFeedbackDays.every(d=>validDay(d)&&d>=r.day&&d<=end))
    }
    out.agentActivationRate=rate(cohort.filter(r=>r.liveFeedbackDays.some(d=>d<=addDays(r.day,29))).length,cohort.length)
  }
  if(apps){
    unique(apps.map(r=>r.app+'/'+r.day))
    let tokens=0n
    for(const r of apps){
      evidence(r)
      assert(typeof r.app==='string'&&r.app.trim()&&typeof r.isAgent==='boolean'&&validCount(r.tokens))
      if(r.isAgent) tokens+=BigInt(r.tokens)
    }
    out.agentApplicationInferenceTokens=String(tokens)
  }
  return out
}
