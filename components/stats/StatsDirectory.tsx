"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "@/components/icons/ArrowRightIcon";
import type { StatDoc } from "@/lib/stats-registry";

type Entry = Pick<StatDoc, "topic" | "question" | "shortTitle" | "slug" | "seoDescription"> & {
  stamp: string | null;
  metric: { label: string; value: string } | null;
  guide: boolean;
};

export function StatsDirectory({ entries }: { entries: Entry[] }) {
  const [query, search] = useState("");
  const [topic, choose] = useState("All");
  const terms = query.toLowerCase().trim().split(/\s+/);
  const topics = ["All", ...new Set(entries.map(e => e.topic))];
  const matches = entries.filter(e => (topic === "All" || topic === e.topic) &&
    terms.every(word => [e.question, e.shortTitle, e.seoDescription, e.metric?.label].join(" ").toLowerCase().includes(word)));

  return (
    <div className="stat-directory">
      <div className="stat-filters">
        <div role="group" aria-label="Filter by topic">
          {topics.map(label => <button key={label} type="button" aria-pressed={topic === label}
            onClick={() => choose(label)}>{label}</button>)}
        </div>
        <label>
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <circle cx="7.5" cy="7.5" r="5.6"/><path d="M12 12l4 4"/>
          </svg>
          <input type="search" aria-label="Search stats" placeholder="Search stats" value={query} onChange={e => search(e.target.value)} />
        </label>
      </div>
      <p className="sr-only" role="status">{matches.length} results</p>
      {matches.map(e => <Link className="stat-entry" key={e.slug} href={"/stats/" + e.slug}>
        <div><h2>{e.question}</h2><p>{e.shortTitle}{e.stamp && <> · {e.stamp}</>}</p></div>
        <div>
          {e.metric ? <><strong>{e.metric.value}</strong><p>{e.metric.label}</p></> : e.guide ? "Read the guide" : "View details"}
        </div>
        <ArrowRightIcon />
      </Link>)}
      {!matches.length && <div className="stat-empty">No matching questions.{" "}
        <button type="button" onClick={() => { search(""); choose("All"); }}>Clear filters</button>
      </div>}
    </div>
  );
}
