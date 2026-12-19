"use client";

import { useState } from "react";
import { scans, day, pct, delta, windows } from "@/lib/ucp-study";
import { trackUsage } from "@/lib/analytics-events";

export default function Compare() {
  const [index, setIndex] = useState(windows.length - 1);
  const [average, setAverage] = useState(true);
  const w = windows[index];
  const period = scans.slice(index, index + 8);
  const left = average ? w.before : w.prior;
  const right = average ? w.after : w.rate;
  const scale = 2 * Math.ceil(Math.max(...period.map(p => p.rate)) / 2);
  function select(next: number, mode: boolean) {
    setIndex(next);
    setAverage(mode);
    trackUsage("chart_interaction", { action: mode ? "compare_means" : "compare_dates", ae_content: "ucp-adoption" });
  }
  return <figure className="ucp-compare">
    <figcaption>
      <span>UCP detection rate</span>
      <label>Week of <select aria-label="Last scan in comparison" value={index} onChange={e => select(Number(e.target.value), average)}>
        {windows.map((row, i) => <option key={row.date} value={i}>{day(row.date)}, 2026</option>)}
      </select></label>
    </figcaption>
    <div role="group" aria-label="Comparison method">
      <button type="button" aria-pressed={average} onClick={() => select(index,true)}>Four-week averages</button>
      <button type="button" aria-pressed={!average} onClick={() => select(index,false)}>Two dates</button>
    </div>
    <div className="ucp-bars" role="list" aria-label="Weekly percentage of successfully scanned domains">
      {period.map((row,i) => <div role="listitem" key={row.date} className={average || i % 4 === 3 ? "" : "excluded"}>
        <div><span style={{ height: row.rate / scale * 100 + "%" }}><b>{pct(row.rate)}</b></span></div>
        <time dateTime={row.date}>{day(row.date)}</time>
      </div>)}
    </div>
    <div aria-live="polite" className="ucp-outcome">
      <div>{average ? "First four" : day(period[3].date)}<b>{pct(left)}</b></div>
      <div>{average ? "Last four" : day(period[7].date)}<b>{pct(right)}</b></div>
      <div>Change<b>{delta(right-left)} pp</b></div>
    </div>
    <p>{average ? "Each week has equal weight." : "Only the highlighted dates enter the calculation."} Changes use unrounded rates. One pp is one percentage point.</p>
  </figure>;
}
