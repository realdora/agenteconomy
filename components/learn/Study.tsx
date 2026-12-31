"use client";
import { executionNote } from "@/lib/checkout-analysis";
import {useState} from "react";
import {evidence,research,stamp} from "@/lib/learn";
export default function Study(){
  const [picked,select]=useState("");
  const group=evidence.find(row=>row.id===picked);
  const items=research.records.filter(r=>!picked||r.group===picked);
  return <section className="lab-study" id="evidence">
    <div className="lab-evidence-heading"><h2>Appendix · What the companies counted</h2>
      <a href={research.path+"/evidence.csv"} download>Download CSV ↓</a></div>
    <p className="lab-scope">The seven announcements below help us check claims about visits, orders and payments. They cannot verify how many shoppers changed brands. The brand-switching figure comes from the Envision Horizons survey.</p>
    <div className="lab-breakdown" role="group" aria-label="Filter by evidence type">
    {evidence.map(g=><button type="button" key={g.id} style={{"--tint":g.color} as React.CSSProperties} aria-pressed={picked===g.id} onClick={()=>select(picked===g.id?"":g.id)}>
      <span>{g.name}</span><b>{g.count}</b><span aria-hidden="true" className="lab-blocks">{research.records.map((r,i)=><i key={r.id} className={i<g.count?"lit":""}/>)}</span>
    </button>)}</div>
    <div className="lab-result" aria-live="polite">
      <p>{group?.note??"Each block represents one announcement. Select a category to inspect the sources."}</p>
      {group&&<button type="button" onClick={()=>select("")}>Show all seven</button>}
    </div>
    <div className="lab-evidence-list">{items.map(r=><details key={r.id} id={r.id}>
      <summary><span><img width="23" height="23" src={"/edition/org-"+r.company.toLowerCase()+".svg"} alt=""/>{r.company}</span>
        <span>{r.observed}</span><time dateTime={r.date}>{stamp(r.date)}</time><b aria-hidden="true"/></summary>
      <div>
        {r.value && <p className="lab-reported"><strong>{r.id==="ali"&&r.value==="120M+"?"Over 120 million":r.value}</strong> {r.label} · {r.period}</p>}
        <p>{r.fact}</p><p><strong>Checkout evidence</strong> {executionNote(r.id)}.</p><p><strong>Limit</strong> {r.limit}</p>
        <a href={r.url}>Read the original disclosure ↗</a></div>
    </details>)}</div>
  </section>
}
