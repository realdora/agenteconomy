"use client";

import { useState } from "react";
import { blocks, day, pct, count, opening, closing, growth, delta } from "@/lib/ucp-study";
import "./chart.css";

const metrics = {
  ucp: { label: "UCP domains", ceiling: 10000, format: count, unit: "Domains with a UCP signal" },
  rate: { label: "UCP rate", ceiling: 10, format: pct, unit: "Share of successful scans" },
  scanned: { label: "Scans", ceiling: 120000, format: count, unit: "Successfully scanned domains" },
};
type Measure = keyof typeof metrics;

export default function ScanChart() {
  const [key, setKey] = useState<Measure>("ucp");
  const { ceiling, format, unit } = metrics[key];
  const change = growth(opening[key], closing[key]);
  const difference = key === "rate" ? delta(closing.rate - opening.rate) + " pp"
    : (change > 0 ? "+" : "−") + Math.abs(change).toFixed(1) + "%";

  return <figure className="scan-chart">
    <figcaption>
      <strong>24 weekly scans</strong>
      <div role="group" aria-label="Weekly measure">
        {(Object.keys(metrics) as Measure[]).map(k =>
          <button type="button" key={k} aria-pressed={key === k} onClick={() => setKey(k)}>{metrics[k].label}</button>
        )}
      </div>
    </figcaption>
    <div className="scan-data" aria-live="polite" aria-atomic="true">
      <div className="scan-unit">{unit} · weekly average</div>
      <div className="scan-blocks">
        {blocks.map(({ rows, ...average }) =>
          <div className="scan-block" key={rows[0].date}>
            <strong>{format(average[key])}</strong>
            <div className="scan-columns" aria-hidden="true">
              {rows.map(d => <span key={d.date} style={{height: (d[key] / ceiling * 100) + "%"}}
                title={day(d.date) + " · " + format(d[key])} />)}
              <i style={{ bottom: (average[key] / ceiling * 100) + "%" }} />
            </div>
            <div className="scan-dates"><span>{day(rows[0].date)}</span> – <span>{day(rows[rows.length-1].date)}</span></div>
          </div>
        )}
      </div>
      <div className="scan-diff"><span>First 8 → last 8 weeks</span><strong>{difference}</strong></div>
    </div>
  </figure>;
}
