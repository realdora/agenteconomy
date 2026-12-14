import type { ReportEdition } from "@/lib/report-catalog";
import { fmt, usd } from "@/lib/stats-data";
import { Fragment } from "react";

const shortNames:Record<string,string> = {
  ercRegistrations: "ERC-8004", baseTransactions: "Base", acpMemos: "Virtuals ACP",
  olasTransactions: "Olas", tempoEvents: "Tempo MPP", x402Txs: "x402 transactions", x402Volume: "x402 volume",
};

const dateLabel = (iso:string) => new Date(iso+"T00:00:00Z").toLocaleDateString("en-US", {month:"short",day:"numeric",timeZone:"UTC"});

type Metric = Pick<ReportEdition["metrics"][number], "id" | "label" | "rows" | "unit" | "grain">;

// A single aggregate for the month cannot tell us anything about individual days.
export function Observations({metrics}:{metrics:Metric[]}) {
  const order = Object.keys(shortNames);
  const rank = (id: string) => order.includes(id) ? order.indexOf(id) : order.length;
  const series = metrics.filter(m => m.grain !== "month" && m.rows.length > 1)
    .sort((a,b) => Number(a.grain === "week") - Number(b.grain === "week") || rank(a.id) - rank(b.id));
  if (!series.length) return null;
  return (
    <section className="observations" aria-labelledby="observations-title">
      <h2 id="observations-title">Activity over the month</h2>
      <fieldset>
        <legend className="sr-only">Select an activity series</legend>
        {series.map((m,i)=>{
          const rows = [...m.rows].sort((a,b)=>a.date.localeCompare(b.date));
          const weekly = m.grain === "week";
          const format = m.unit === "USD" ? usd : fmt;
          const high = Math.max(...rows.map(r=>r.value));
          const magnitude = Math.pow(10, Math.floor(Math.log10(high || 1)));
          const ceiling = Math.max(2, Math.ceil(high / magnitude * 2) * magnitude / 2);
          // Evenly distributed ticks, with the actual first and last dates retained.
          const ticks = Array.from({length:5}, (_,k)=>Math.round((rows.length-1)*k/4));
          const id = "series-"+m.id;
          return (
            <Fragment key={id}>
              <input type="radio" name="series" className="sr-only" id={id} defaultChecked={i===0} aria-controls={id+"-bars"} />
              <label htmlFor={id}>{shortNames[m.id] ?? m.label}</label>
              <figure id={id+"-bars"}>
                <figcaption>{m.label} <span>{weekly ? "Weekly" : "Daily"}</span></figcaption>
                <div className="plot">
                  <div className="scale" aria-hidden="true">
                    {[ceiling,ceiling/2,0].map(v=><span key={v}>{format(v)}</span>)}
                  </div>
                  <div className="columns-plot" data-grain={m.grain}>
                    {rows.map(({date,value},j)=>{
                      const at = dateLabel(date);
                      const label = (weekly ? "Week of " : "") + at;
                      return (
                        <button key={date} type="button" className="observation"
                          aria-label={label + ", " + format(value)}
                          data-position={j/rows.length < .26 ? "left" : j/rows.length > .74 ? "right" : "middle"}>
                          <i style={{height:`${value/ceiling*100}%`}} />
                          <span className="datum">{label} · <b>{format(value)}</b></span>
                          {(weekly || ticks.includes(j)) &&
                            <span aria-hidden="true" className={ticks.indexOf(j)%2===1 ? "tick tick-secondary" : "tick"}>{at}</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <p>{weekly ? "Each bar covers a complete week beginning on the date shown." : "Each bar shows one UTC day."} Only metrics with dated daily or weekly records appear here.</p>
              </figure>
            </Fragment>
          );
        })}
      </fieldset>
    </section>
  );
}
