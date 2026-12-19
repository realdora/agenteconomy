"use client";

import { trackUsage } from "@/lib/analytics-events";
import { useId, useState } from "react";
import type { ChartSpec } from "@/lib/stats-registry";

type Point = ChartSpec["points"][number];
const month = /^([A-Z][a-z]{2}) (\d{2})$/;
const iso = /^\d{4}-\d{2}-\d{2}$/;

function periodLabel(label: string, short = false) {
  if (month.test(label)) return label.replace(month, short ? "$1 ’$2" : "$1 20$2");
  if (!iso.test(label)) return label;
  return new Date(label).toLocaleDateString("en-US", {
    timeZone: "UTC", month: "short", day: "numeric", year: short ? undefined : "numeric",
  });
}

function valueLabel(p: Point, unit: string) {
  if (p.display) return p.display;
  if (unit === "USD") return p.value.toLocaleString("en-US", { style: "currency", currency: "USD" });
  return p.value.toLocaleString("en-US") + (unit === "% share" ? "%" : "");
}

function axis(n: number, unit: string) {
  return (unit === "USD" ? "$" : "") + n.toLocaleString("en-US", {
    notation: "compact", maximumSignificantDigits: 3,
  });
}

function Series({ chart }: { chart: ChartSpec }) {
  const { points, unit, period, kind } = chart;
  const id = useId();
  const last = points.length - 1;
  const [selected, select] = useState<number | null>(null);
  const index = Math.min(selected ?? last, last);
  const active = points[index];
  const bars = kind === "bars";
  const high = Math.max(0, ...points.map(p => p.value)) || 1;
  const magnitude = 10 ** Math.floor(Math.log10(high / 4));
  const top = 4 * magnitude * Math.ceil(high / 4 / magnitude);
  const x = (i: number) => 100 * (bars ? (i + 0.5) / points.length : i / last);
  const y = (i: number) => 100 * (1 - points[i].value / top);
  const label = (p: Point) => (period === "week" ? "Week of " : "") + periodLabel(p.label) + (p.partial ? " · In progress" : "");
  const ticks = Array.from({ length: Math.min(last, 4) + 1 }, (_, i) => Math.round(i * last / Math.min(last, 4)));

  // Keep missing observations out of the series. In particular, never draw
  // a connecting line across a gap in the daily or weekly feed.
  const breaks = (i: number) => i > 0 && iso.test(points[i].label) &&
    Date.parse(points[i].label) - Date.parse(points[i - 1].label) > (period === "week" ? 7 : 1) * 86400000;
  const line = points.map((_, i) => (i === 0 || breaks(i) ? "M" : "L") + x(i) + "," + y(i)).join(" ");
  const hasGaps = points.some((_, i) => breaks(i));

  return (
    <div className="stat-series">
      <div className="stat-readout">
        <span>{label(active)}</span>
        <strong>{valueLabel(active, unit)}</strong>
      </div>
      <div className="stat-plot" onPointerLeave={e => { if (e.pointerType === "mouse") select(null); }}
        onPointerMove={e => {
          const rect = e.currentTarget.getBoundingClientRect();
          const fraction = (e.clientX - rect.left) / rect.width;
          select(Math.max(0, Math.min(last, bars ? Math.floor(fraction * points.length) : Math.round(fraction * last))));
        }}>
        {[0, 1, 2, 3, 4].map(t => (
          <span key={t} className="stat-gridline" style={{ bottom: t * 25 + "%" }}><span>{axis(t * top / 4, unit)}</span></span>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {bars ? points.map((p, i) => (
            <rect key={p.label} x={x(i) - 36 / points.length} width={72 / points.length}
              y={y(i)} height={100 - y(i)} fill={i === index ? "var(--green)" : "#56b592"} opacity={p.partial ? 0.55 : 1}/>
          )) : <>
            {!hasGaps && <>
              <defs>
                <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
                  <stop stopColor="#009e68" stopOpacity=".19" />
                  <stop offset="1" stopColor="#009e68" stopOpacity=".01" />
                </linearGradient>
              </defs>
              <path d={line + " L100,100 L0,100 Z"} fill={"url(#" + id + ")"} />
            </>}
            <path d={line} fill="none" stroke="var(--green)" strokeWidth="2.3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          </>}
        </svg>
        {!bars && points.map((p, i) => (i === index || hasGaps || points.length < 20) &&
          <span key={p.label} className={"stat-dot" + (i === index ? " current" : "")}
            style={{ left: x(i) + "%", top: y(i) + "%" }} />)}
        {selected !== null && <span className="stat-cursor" style={{ left: x(index) + "%" }} />}
        {ticks.map(i => <span className={"stat-tick" + (i === 0 ? " first" : i === last ? " last" : ticks.length % 2 && i === Math.round(last / 2) ? " middle" : "")}
          key={i} style={{ left: i === 0 ? "0%" : i === last ? "100%" : x(i) + "%" }}>
          {periodLabel(points[i].label, true)}
        </span>)}
        <input aria-label={chart.title} aria-valuetext={label(active) + ", " + valueLabel(active, unit) + " " + unit}
          type="range" min={0} max={last} value={index} onChange={e => select(e.target.valueAsNumber)}
          onBlur={() => select(null)} />
      </div>
      {hasGaps && <p className="stat-gap">Only observed dates are shown. Breaks indicate gaps in coverage.</p>}
    </div>
  );
}

function Comparison({ chart }: { chart: ChartSpec }) {
  const max = chart.unit === "% share" ? 100 : Math.max(1, ...chart.points.map(p => p.value));
  return (
    <ul className="stat-bars">
      {chart.points.map(p => <li key={p.label}>
        <span>{p.label}</span><strong>{valueLabel(p, chart.unit)}</strong>
        <div><span style={{ width: (100 * p.value / max) + "%" }} /></div>
      </li>)}
    </ul>
  );
}

// The full series is present in the initial HTML, including the table view.
export function StatChart({ chart: main, monthly }: { chart: ChartSpec; monthly?: ChartSpec }) {
  const [byMonth, setByMonth] = useState(false);
  function track(action: string) {
    trackUsage("chart_interaction", { action, ae_content: location.pathname.split("/").pop() ?? "stats" });
  }
  const chart = byMonth && monthly ? monthly : main;
  const [table, showTable] = useState(false);
  const points = chart.points.filter(p => Number.isFinite(p.value));
  if (points.length < 2) return null;
  const data = { ...chart, points };
  return (
    <figure className="stat-figure">
      <figcaption>
        <span>{chart.title}</span>
        <button type="button" aria-label={table ? "Show chart" : "Show data table"} onClick={() => { showTable(!table); track(table ? "view_chart" : "view_table"); }}>
          <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" fill="none" aria-hidden="true">
            {table ? <path d="M1 13h14M1 10l5-5 4 3 5-6" /> : <><rect x="1.5" y="2" width="13" height="12" rx="1"/><path d="M2 6h12M2 10h12M7 2v12"/></>}
          </svg>
          {table ? "Chart" : "Table"}
        </button>
      </figcaption>
      {monthly && <div className="stat-period" role="group" aria-label="Transaction totals">
        <button type="button" aria-pressed={!byMonth} onClick={() => { if (byMonth) { setByMonth(false); track("view_cumulative"); } }}>Cumulative</button>
        <button type="button" aria-pressed={byMonth} onClick={() => { if (!byMonth) { setByMonth(true); track("view_monthly"); } }}>Monthly</button>
      </div>}
      <div hidden={table} className="stat-graphic">
        {chart.period ? <Series chart={data} /> : <Comparison chart={data} />}
      </div>
      <div className="stat-datagrid" hidden={!table} tabIndex={0} role="region" aria-label="Data table">
        <table>
          <caption className="sr-only">{chart.title}, in {chart.unit}</caption>
          <thead><tr><th scope="col">{chart.period === "week" ? "Week of" : chart.period ? "Period" : "Category"}</th><th scope="col">{chart.unit}</th></tr></thead>
          <tbody>{points.map(p => <tr key={p.label}>
            <th scope="row">{chart.period ? periodLabel(p.label) : p.label}{p.partial && " · In progress"}</th>
            <td>{valueLabel(p, chart.unit)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <div className="stat-chart-foot">
        <span>{chart.unit}</span>
        <img src="/edition/transfer-light-static.svg" width="110" height="17" alt="AgentEconomy" />
      </div>
    </figure>
  );
}
