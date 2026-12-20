"use client";

import { useState } from "react";
import { trackUsage } from "@/lib/analytics-events";
import { scans, last, pct, day } from "@/lib/ucp-study";
import { research, evidence } from "@/lib/learn";

const weeks = scans.slice(-8);
const steps = [0, 2, 4, 6];
const top = Math.max(...steps);
const monthDay = (n: number) => day(weeks[n].date);

export function AdoptionChart() {
  const [average, setAverage] = useState(false);
  const a = average ? last.before : last.prior;
  const b = average ? last.after : last.rate;
  function select(mode: boolean) {
    if (mode === average) return;
    setAverage(mode);
    trackUsage("chart_interaction", { action: mode ? "compare_means" : "compare_dates", ae_content: "ucp-adoption" });
  }
  const range = (n: number) => average ? monthDay(n-3) + " – " + monthDay(n) : monthDay(n);
  return <figure className="ri-chart">
    <figcaption className="ri-caption">
      <strong>UCP detection</strong>
      <div role="group" aria-label="Compare UCP detection rates">
        <button type="button" aria-pressed={!average} onClick={() => select(false)}>Two dates</button>
        <button type="button" aria-pressed={average} aria-label="4-week averages" onClick={() => select(true)}>4-week avg.</button>
      </div>
    </figcaption>
    <div className="ri-plot" data-average={average} role="img"
      aria-label={"UCP detection in weekly Cloudflare scans. " + weeks.map(w => day(w.date) + ", " + pct(w.rate)).join(". ")}>
      {steps.map(n => <span className="ri-grid" key={n} style={{ bottom: n / top * 100 + "%" }}><span>{n}%</span></span>)}
      {weeks.map((row, i) => <div key={row.date} className="ri-bar">
        <div className={i%4 === 3 ? "ri-mark" : ""} style={{height: row.rate/top*100 + "%"}} />
        <time dateTime={row.date}>{day(row.date)}</time>
      </div>)}
      {[a,b].map((rate, i) => <div key={i} className="ri-level" style={{bottom: rate / top * 100 + "%"}}>
        <strong>{rate.toFixed(3)}%</strong>
      </div>)}
    </div>
    <div aria-live="polite" className="ri-chart-foot">
      <span>{range(3)} → {range(7)}</span>
      <strong title="Change is calculated before rounding the two rates.">{b > a ? "+" : "−"}{Math.abs(b-a).toFixed(2)} <span>percentage points</span></strong>
    </div>
  </figure>;
}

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
      <strong>Reports of agent payments</strong>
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
        : <><span>Agent made a payment</span><span>Other evidence</span></>}
    </div>
  </figure>;
}
