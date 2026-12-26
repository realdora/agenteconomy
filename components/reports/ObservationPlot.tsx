"use client";

import { useState, type PointerEvent } from "react";

type Point = { at:string; value:string; height:number; tick:boolean; secondary:boolean };
type Props = { label:string; grain:"day" | "week"; scale:string[]; points:Point[] };

// Each series owns its cursor. Native radio buttons still switch series without JS.
export function ObservationPlot({ label, grain, scale, points }:Props) {
  const last = points.length - 1;
  const [index, setIndex] = useState(last);
  const select = (i:number) => setIndex(Math.max(0, Math.min(last, i)));
  const point = points[index];
  const date = (grain === "week" ? "Week of " : "") + point.at;

  function inspect(e:PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || (e.pointerType !== "mouse" && !e.buttons)) return;
    const box = e.currentTarget.getBoundingClientRect();
    select(Math.floor((e.clientX - box.left) * points.length / box.width));
  }

  return (
    <>
      <div className="observation-reading">
        {([-1, 1] as const).map(step => (
          <button key={step} type="button" tabIndex={-1}
            aria-label={step === -1 ? "Previous observation" : "Next observation"}
            disabled={index + step < 0 || index + step > last}
            onClick={()=>select(index+step)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={step === -1 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
            </svg>
          </button>
        ))}
        <div><span>{date}</span><strong>{point.value}</strong></div>
      </div>
      <div className="plot">
        <div className="scale" aria-hidden="true">
          {scale.map((v,i)=><span key={i}>{v}</span>)}
        </div>
        <div className="columns-plot" data-grain={grain} tabIndex={0} role="slider"
          aria-label={label + (grain === "week" ? " by week" : " by day")}
          aria-valuemin={1} aria-valuemax={points.length} aria-valuenow={index+1}
          aria-valuetext={date + ", " + point.value}
          onKeyDown={e=>{
            const keys:Record<string,number> = {
              ArrowLeft:index-1, ArrowDown:index-1, ArrowRight:index+1, ArrowUp:index+1,
              Home:0, End:last,
            };
            if (Object.hasOwn(keys,e.key)) {
              e.preventDefault();
              select(keys[e.key]);
            }
          }}
          onPointerDown={e=>{
            if (!e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            inspect(e);
          }}
          onPointerMove={inspect}>
          {points.map(({at,height,tick,secondary},i)=>(
            <div className="observation" data-selected={i===index} key={at} aria-hidden="true">
              <i style={{height:height+"%"}} />
              {tick && <span className={secondary ? "tick tick-secondary" : "tick"}>{at}</span>}
            </div>
          ))}
        </div>
      </div>
      <div className="sr-only observation-values">
        <table>
          <caption>{label}</caption>
          <thead><tr><th>{grain === "week" ? "Week of" : "Date"}</th><th>Value</th></tr></thead>
          <tbody>{points.map(p=><tr key={p.at}><th scope="row">{p.at}</th><td>{p.value}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  );
}
