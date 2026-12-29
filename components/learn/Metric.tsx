import { bazaar } from "@/lib/bazaar";
import { getActivityFeed, getActivityWeb } from "@/lib/activity-feed";
import { commerceScan } from "@/lib/commerce";
import { DASHBOARD_URL } from "@/lib/site-data";
import { stamp } from "@/lib/learn";
async function readMetric(key:string){
  if(key==="ucp"||key==="listings"){
    const web=await getActivityWeb();
    if(key==="ucp"){
      const scan=commerceScan(web?.standardsAdoption);
      return {day:scan?.date,value:scan?.checks.find(r=>r.name==="UCP")?.value,label:"domains with a UCP signal",source:"Cloudflare Radar",target:"/agentic-commerce",caveat:"Includes partial implementations."};
    }
    const {official}=bazaar(web);
    return {day:official?.asOf.slice(0,10),value:official?.total,label:"service listings",source:"Coinbase x402 Bazaar",target:"/agent-supply#listings",caveat:"A listing is an offer to sell a service."};
  }
  const feed=await getActivityFeed().catch(()=>null);
  if(key==="agents"){
    const r=feed?.erc8004Registry?.daily?.at(-1);
    return {day:r?.day,value:r?.agents,label:"new registrations that day",target:"/erc-8004",source:"ERC-8004 registry",caveat:"An operator may register more than one identity."};
  }
  const r=feed?.x402?.daily?.at(-1);
  return {day:r?.day,value:r?.txs,label:"tracked x402 records that day",source:"AgentEconomy",target:"/x402#activity",caveat:"Includes EVM activity and Solana transfers."};
}

export async function Metric({metric}:{metric:string}){
  const r=await readMetric(metric);
  const available=r.day&&Number.isFinite(Date.parse(r.day))&&Number.isSafeInteger(r.value)&&r.value>=0;
  return <aside className="lab-metric">
    <div className="lab-label">{r.source}</div>
    {available?<><strong>{r.value.toLocaleString("en-US")}</strong><p>{r.label}</p>
      <small><time dateTime={r.day}>{stamp(r.day)}</time><br/>{r.caveat}</small>
    </>:<p>Data unavailable for this snapshot.</p>}
    <a href={DASHBOARD_URL+r.target}>{metric==="listings"?"Explore services":"Explore the chart"} →</a>
  </aside>
}
