"use client";

import { useState } from "react";
import { trackUsage } from "@/lib/analytics-events";
import { research, evidence } from "@/lib/learn";

const receipts = [...research.records].sort((a,b) => Number(b.group==="action") - Number(a.group==="action"));
const agentCount = receipts.filter(row => row.group==="action").length;
const detail = (row: typeof receipts[number]) => row.company + " · " + evidence.find(g=>g.id===row.group)?.name;

function Receipt({ acted }: { acted: boolean }) {
  return <svg viewBox="0 0 74 105" fill="none" aria-hidden="true">
    <path d="M1 1h72v102l-6-4-6 4-6-4-6 4-6-4-6 4-6-4-6 4-6-4-6 4-6-4-6 4Z" fill={acted ? "#433776" : "#fcfaff"} stroke={acted ? "#433776" : "#b2abcc"} strokeWidth="1.25" />
    {acted ? <>
      <circle cx="37" cy="33" r="20" fill="#d7ccff" />
      <path d="M32 29v8m10-8v8" stroke="#433776" strokeWidth="5.2" strokeLinecap="round" />
    </> : <path d="M13 18h29M13 33h48M13 45h38" stroke="#b2abcc" strokeWidth="4"/>}
    <path d="M13 65h48m-48 12h32" stroke={acted ? "#d7ccff" : "#c2bdda"} strokeWidth="3" />
  </svg>;
}

export function CheckoutEvidence() {
  const [chosen,setChosen]=useState<string | null>(null);
  const [hovered,setHovered]=useState<string | null>(null);
  const item=receipts.find(r=>r.id===(hovered ?? chosen));
  return <figure className="ri-receipts" onPointerLeave={()=>setHovered(null)}>
    <figcaption className="ri-caption">
      <strong>Agent checkout workflows</strong>
      <span>{agentCount} of {receipts.length}</span>
    </figcaption>
    <div role="group" className="ri-papers" aria-label="Company announcements">
      {receipts.map((r, i) => <button key={r.id} type="button" aria-pressed={chosen===r.id}
        aria-label={detail(r) + ". " + r.title}
        onPointerEnter={ev=>{ if (ev.pointerType==="mouse") setHovered(r.id); }}
        onFocus={()=>setHovered(null)}
        onClick={()=>{
          setChosen(chosen===r.id ? null : r.id);
          setHovered(null);
          if (chosen!==r.id) trackUsage("chart_interaction", { action: "inspect_disclosure", ae_content: "who-checked-out" });
        }}>
        <Receipt acted={r.group==="action"}/>
        <span>{String(i+1).padStart(2,"0")}</span>
      </button>)}
    </div>
    <div className="ri-legend" aria-live="polite">
      {item ? <a href={item.url} target="_blank" rel="noopener noreferrer">{item.title} ↗</a>
        : <><span>Agent workflow</span><span>Other evidence</span></>}
    </div>
  </figure>;
}
