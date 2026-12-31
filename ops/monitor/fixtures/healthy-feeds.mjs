// Synthetic, fixed-clock inputs. Offline regressions must not inherit a live
// producer outage, refresh hold, activity change, or expiring review date.
import {contract,reserve,version,utc,firstDay} from '../../../scripts/quality/tempo-contracts.mjs'
// Mirror the visible fields of /stats/x402-daily-transactions. Keep the
// daily figure first, as on Stats. Do not use prose alone as a healthy page.
export function dailyPageHtml(day,count,unit='payment records') {
  return `<html><head><link rel="canonical" href="https://agenteconomy.to/stats/x402-daily-transactions"/></head>
    <body><main id="overview" class="ae-route-page stat-page"><header>
    <p class="stat-answer">Tracked x402 facilitator addresses recorded ${count} ${unit} on ${day}, the latest complete UTC day, and 986,523 over the seven complete days ending ${day}.</p>
    </header><div class="stat-snapshot"><div class="stat-lead"><div>Latest complete UTC day</div><strong class="">${count}</strong><small>${day}</small></div></div></main></body></html>`
}

export function healthyFeeds(iso = '2026-10-22T02:00:00Z') {
  const keys = ['x402Cumulative','x402Daily','x402Chains','x402TokenSplit','baseAgentic','virtualsAcp','erc8004Registry','olas']
  const daily = Array.from({length:9}, (_,i) => ({day:new Date(Date.parse(iso.slice(0,10))-(9-i)*864e5).toISOString().slice(0,10),txs:10000}))
  const address = '0x'+'a'.repeat(40)
  const canonical = {
    updatedAt:iso,
    meta:{queries:Object.fromEntries(keys.map((key,i)=>[key,{executedAt:iso,executionId:String(i+1).padStart(26,'0')}]))},
    x402:{totalTxs:90000,totalVolume:10000,daily,
      chains:[{chain:'base',txs:90000}],chainsAsOf:daily.at(-1).day+'T23:59:59.999Z',
      recentFacilitators:daily.map(row=>({...row,project:'Coinbase'})),
      coverage:{registryVersion:'2026-10-22-coinbase-base-v2',reviewedAt:iso.slice(0,10),expandedCoverageFrom:daily[0].day,coinbaseBaseAddresses:[address]}},
    baseAgentic:{totalTxs:10000},virtualsAcp:{totalMemos:10000},erc8004Registry:{totalAgents:10000},olas:{totalTxs:10000}
  }
  const web=Object.fromEntries(['agentTokens','x402Services','agentSupply','virtuals','devAdoption','masumi','solanaAgents','standardsAdoption','inferenceDemand','x402TokenSplit'].map(key=>[key,{asOf:iso}]))
  web.updatedAt=iso
  Object.assign(web.x402Services,{uniqueProviders:100,totalListings:5000,reportedTotal:5000,
    returnedListings:5000,unreturnedListings:0,duplicateListings:0,
    walk:{limit:1000,pages:5,total:5000,distinctUrls:5000,headRechecked:true,sha256:'b'.repeat(64)}})
  const weeks=[]
  for(let n=Date.parse('2026-07-06');n<=Date.parse(iso);n+=7*864e5)
    weeks.push({date:new Date(n).toISOString().slice(0,10),scanned:100,attempted:110,counts:{ucp:12,acp:2,ap2:0,x402:2,mpp:4}})
  web.standardsAdoption={asOf:iso,weekly:weeks,meta:{date:weeks.at(-1).date,successfulDomains:100,totalDomains:110},
    rows:Object.entries(weeks.at(-1).counts).map(([check,value])=>({check,value}))}
  web.virtuals.aggregates={asOf:iso}
  const end=daily.at(-1).day
  web.inferenceDemand.days=[{date:end}]
  const extensions={updatedAt:iso,runs:{}}
  for(const key of ['acpV2','erc8004Sources']){
    extensions[key]={asOf:end,daily:[{day:end}]}
    extensions.runs[key]={ok:true,collectedDay:iso.slice(0,10),window:{start:end,end}}
  }
  extensions.erc8004Sources.daily[0].total=10
  extensions.erc8004Sources.reconcile={mismatches:[],history:{from:end,through:end,comparedDays:1,
    matchedDays:1,missing:[],mismatches:[]}}
  const headTs=Date.parse(iso)/1000
  canonical.tempoMpp={totalEvents:2,uniquePayers:1,uniquePayees:1,byType:{Settled:2},
    daily:[{day:utc(headTs-86400),events:2,reserveEvents:1,payers:1,payees:1,byType:{Settled:2}}],coverage:{version,chain:4217,firstBlock:'9764000',headBlock:'40000000',
    headTs,from:firstDay,through:utc(headTs-86400),logs:2,emitters:{[contract]:1,[reserve]:1}}}
  return {extensions,canonical,apex:structuredClone(canonical),dashboard:structuredClone(canonical),web,tempo:{...canonical.tempoMpp,updatedAt:iso},
    payaiSupported:{kinds:[{network:'solana',extra:{feePayer:'2wKupLR9q6wXYppw8Gr2NvWxKBUqm4PPJKkQfoxHDBg4'}}]},
    coinbaseRegistry:{source:`[Network.BASE]: [{ address: '${address}', tokens: [] }], [Network.SOLANA]: []`},
    x402Page:{source:dailyPageHtml(daily.at(-1).day,10000)}}
}
