"use client";

// ProductsSection — the protocol index. Five tracked standards as an editorial
// ledger: numbered rows with the real headline total and the real activity series
// per protocol (data.json values via lib/protocol-index). Rows stagger in and the
// sparklines draw on scroll-into-view; everything links to its protocol page.

import { useEffect, useState } from "react";

import type { ProtocolIndexData, ProtocolRow } from "@/lib/protocol-index";
import { formatMetric } from "@/lib/protocol-index";

import { formatUpdated, useInViewReplay } from "./PlatformTerminal";
import { TRACKED_PROTOCOLS_WORD } from "@/lib/coverage";

const SPARK_W = 200;
const SPARK_H = 40;
const SPARK_PAD = 3;

// Plot the real per-period rate — the genuine ups and downs of each protocol's
// daily/weekly activity (a flat or declining protocol honestly reads as one).
function sparkPoints(data: number[]): [number, number][] {
  // Guard a degenerate upstream series (a thin/empty daily snapshot): <2 points would
  // make step = SPARK_W/0 = Infinity → NaN coords, and an empty array crashes the
  // trailing-dot lookup. Fall back to a flat baseline.
  if (data.length < 2) {
    const y = SPARK_PAD + (SPARK_H - SPARK_PAD * 2) / 2;
    return [
      [0, y],
      [SPARK_W, y],
    ];
  }
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const step = SPARK_W / (data.length - 1);
  return data.map(
    (v, i) =>
      [i * step, SPARK_PAD + (SPARK_H - SPARK_PAD * 2) * (1 - (v - min) / range)] as [number, number],
  );
}

function Spark({ data, color, idx, drawn }: { data: number[]; color: string; idx: number; drawn: boolean }) {
  const pts = sparkPoints(data);
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${SPARK_W} ${SPARK_H}`} height={SPARK_H} preserveAspectRatio="none" className="overflow-visible block w-full">
      <polyline
        points={pts.map((p) => p.join(",")).join(" ")}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          strokeDasharray: len,
          strokeDashoffset: drawn ? 0 : len,
          transition: `stroke-dashoffset 1.4s ease-out ${0.25 + idx * 0.12}s`,
        }}
      />
      <circle
        cx={last[0]}
        cy={last[1]}
        r={2.5}
        fill={color}
        style={{ opacity: drawn ? 1 : 0, transition: `opacity 0.3s ease-out ${1.55 + idx * 0.12}s` }}
      />
    </svg>
  );
}

function ProtocolMark({ row }: { row: ProtocolRow }) {
  return (
    <span className="ae-pi-mark flex items-center justify-center bg-white rounded-[11px] w-11 h-11 shrink-0 overflow-hidden">
      {row.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={row.logo} alt="" className="w-7 h-7 object-contain" />
      ) : (
        <span className="font-mono font-semibold text-[16px] text-[#15151a]">{row.name.charAt(0)}</span>
      )}
    </span>
  );
}

function LedgerRow({ row, idx, drawn }: { row: ProtocolRow; idx: number; drawn: boolean }) {
  // x402 is the busiest rail in the index. Give its row a quiet, persistent lift —
  // always-on accent rule + accent-colored total — to foreshadow the dedicated
  // x402 section below. The rest stay neutral.
  const isLead = row.slug === "x402";
  return (
    <a
      href={row.href}
      className={`ae-pi-row group relative border-t border-white/10 last:border-b hover:bg-white/[0.02] transition-colors ${
        isLead ? "bg-white/[0.018]" : ""
      }`}
      style={{ animationDelay: `${idx * 0.09}s` }}
    >
      {/* protocol-colored rule: persistent for the leader, hover-revealed otherwise */}
      <span
        className={`absolute left-0 top-0 bottom-0 w-[2px] transition-opacity ${
          isLead ? "opacity-90" : "opacity-0 group-hover:opacity-100"
        }`}
        style={{ background: row.color }}
      />

      <span className="ae-pi-idx font-mono text-[12px] tabular-nums text-white/30 group-hover:text-white/60 transition-colors">
        {String(idx + 1).padStart(2, "0")}
      </span>

      <span className="ae-pi-head flex items-center gap-4 min-w-0">
        <ProtocolMark row={row} />
        <span className="min-w-0">
          <span className="block text-white font-medium text-[17px] leading-tight tracking-tight">{row.name}</span>
          <span className="block text-white/50 text-[13px] leading-snug mt-1">{row.desc}</span>
        </span>
      </span>

      <span className="ae-pi-spark flex flex-col gap-1.5">
        {row.spark.length >= 2 ? <Spark data={row.spark} color={row.color} idx={idx} drawn={drawn} /> : null}
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/30">{row.sparkUnit}</span>
      </span>

      <span className="ae-pi-metric flex flex-col items-end gap-1">
        <span
          className={`text-white text-[26px] leading-none tracking-tight tabular-nums ${
            isLead ? "font-semibold" : "font-medium"
          }`}
          style={isLead ? { color: row.color } : undefined}
        >
          {formatMetric(row.metric)}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/40 text-right whitespace-nowrap">
          {row.unit}
        </span>
        {row.extra ? (
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/25 text-right whitespace-nowrap">
            {row.extra}
          </span>
        ) : null}
      </span>

      <span className="ae-pi-arrow flex justify-end text-white/30 group-hover:text-white group-hover:translate-x-1 transition">
        <svg width="16" height="16" viewBox="0 0 256 256" fill="currentColor">
          <path d="M221.66,133.66l-72,72a8,8,0,0,1-11.32-11.32L196.69,136H40a8,8,0,0,1,0-16H196.69L138.34,61.66a8,8,0,0,1,11.32-11.32l72,72A8,8,0,0,1,221.66,133.66Z" />
        </svg>
      </span>
    </a>
  );
}

export function ProductsSection({ data }: { data: ProtocolIndexData }) {
  const { ref, playKey } = useInViewReplay<HTMLDivElement>();
  const [drawn, setDrawn] = useState(false);
  const updated = data.updatedAt ? formatUpdated(data.updatedAt) : null;

  useEffect(() => {
    setDrawn(false);
    const t = setTimeout(() => setDrawn(true), 60);
    return () => clearTimeout(t);
  }, [playKey]);

  return (
    <section id="protocols" className="py-16 md:py-24 lg:py-24 border-t border-white/10">
      <div className="w-[1240px] max-w-full mx-auto px-5">
        <div className="flex items-end justify-between gap-6 mb-4">
          <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-white/45">Protocol index</span>
          {updated ? (
            <span className="ae-pi-updated font-mono text-[11px] uppercase tracking-[0.18em] text-white/35 whitespace-nowrap">
              updated {updated}
            </span>
          ) : null}
        </div>
        <h2 className="font-display italic text-white text-[26px] md:text-4xl leading-snug tracking-tight text-balance max-w-3xl mb-10 md:mb-14">
          {TRACKED_PROTOCOLS_WORD} standards, measured on-chain.
        </h2>

        <div key={playKey} ref={ref} className="flex flex-col">
          {data.rows.map((row, i) => (
            <LedgerRow key={row.slug} row={row} idx={i} drawn={drawn} />
          ))}
        </div>

        <p className="text-white/55 text-[14px] leading-relaxed max-w-3xl mt-6 font-display italic">
          Plus Base agentic-ecosystem activity ({formatMetric(data.baseAgenticTxs)} transactions) — tracked as
          ecosystem context in the daily feed below, not as a standard. Source: agenteconomy.to/data.json.
        </p>
      </div>
    </section>
  );
}
