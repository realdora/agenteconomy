import {research,evidence} from "@/lib/learn";
export const dynamic="force-static";
const csv=(v:string)=>'"'+v.replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';
export function GET(){
  const rows=[["Publisher","Publication date","Observation period","Classification","Evidence","Limit","Source","Review date"],
    ...research.records.map(r=>[r.company,r.date,r.period,evidence.find(g=>g.id===r.group)!.name,r.fact,r.limit,r.url,research.date])];
  return new Response(rows.map(r=>r.map(csv).join(",")).join("\r\n")+"\r\n",{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="agenteconomy-checkout-2026-12.csv"'}})
}
