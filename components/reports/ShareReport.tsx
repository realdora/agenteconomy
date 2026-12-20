"use client";

import { useEffect, useRef, useState } from "react";
import type { ShareDetails } from "@/lib/report-share";
import { reportURL } from "@/lib/distribution.mjs";
import { trackUsage } from "@/lib/analytics-events";

export function ShareReport({ details }: { details: ShareDetails }) {
  const { month, title, text, url, image, alt, revision, feature } = details;
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState("");
  const [native, setNative] = useState(false);
  const [visible, setVisible] = useState(false);
  const [preview, setPreview] = useState("");
  const [failed, setFailed] = useState(false);

  // The downloaded file is the same PNG the reader just saw, even if the
  // connection drops or the browser would re-request a protected image.
  useEffect(() => {
    if (!visible) return;
    const controller = new AbortController();
    let src = "";
    async function load() {
      try {
        const response = await fetch(image, { signal: controller.signal });
        if (!response.ok || !response.headers.get("content-type")?.startsWith("image/png")) {
          throw new Error("Missing share image");
        }
        const file = await response.blob();
        if (controller.signal.aborted) return;
        src = URL.createObjectURL(file);
        setPreview(src);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => {
      controller.abort();
      if (src) URL.revokeObjectURL(src);
    };
  }, [visible, image]);

  const tagged = (action: string) => reportURL(url, month, action);
  const report = (action: string) => trackUsage("report_share", {
    month, action, ae_content: "report_" + month,
  });
  const x = "https://twitter.com/intent/tweet?" + new URLSearchParams({ text, url: tagged("x_intent") });
  const linkedIn = "https://www.linkedin.com/sharing/share-offsite/?" + new URLSearchParams({ url: tagged("linkedin_intent") });
  const link = tagged("copy_link");
  const post = text + "\n" + tagged("copy_post");
  const [copyFallback, setCopyFallback] = useState<"link" | "post" | null>(null);

  function open() {
    setStatus("");
    setPreview("");
    setFailed(false);
    setCopyFallback(null);
    setVisible(true);
    setNative(typeof navigator.share === "function");
    dialog.current?.showModal();
    report("open");
  }
  async function copy(summary: boolean) {
    const value = summary ? post : link;
    setCopyFallback(null);
    try {
      await navigator.clipboard.writeText(value);
      setStatus(summary ? "Highlights and link copied" : "Link copied");
      report(summary ? "copy_post" : "copy_link");
    } catch {
      const field = dialog.current?.querySelector("textarea");
      setCopyFallback(summary ? "post" : "link");
      if (field) requestAnimationFrame(() => { field.focus(); field.select(); });
      setStatus("Select Copy to copy the highlighted text.");
    }
  }
  async function share() {
    try {
      await navigator.share({ title, text, url: tagged("native") });
      report("native");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setStatus("Use Copy link to share from this browser.");
    }
  }
  return (
    <>
      <button type="button" className="share-report" onClick={open} aria-haspopup="dialog">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 15V3m-5 5 5-5 5 5M5 11H3v10h18V11h-2" />
        </svg>Share
      </button>
      <dialog className="share-sheet" data-insight={feature ? "" : undefined} ref={dialog} aria-labelledby="share-title" onClose={()=>setVisible(false)}
        onClick={e=>{if(e.target===e.currentTarget) dialog.current?.close();}}>
        <div className="share-content">
          <div className="share-head">
            <h2 id="share-title">Share this report</h2>
            <button type="button" aria-label="Close sharing" onClick={()=>dialog.current?.close()}>×</button>
          </div>
          {failed ? <p>Image unavailable. You can still share the report link.</p> :
            preview ? <img className="share-preview" src={preview} alt={alt} width={1200} height={630} onError={()=>setFailed(true)} /> :
            <div className="share-preview share-pending" role="status">Preparing image…</div>}
          <div className="share-options">
            <button type="button" className="copy-link" onClick={()=>copy(false)}>Copy link</button>
            {!failed && (preview ? <a href={preview} download={`agenteconomy-${month}-ed${revision}.png`} onClick={()=>report("download")}>Save image</a> :
              <button type="button" disabled>Save image</button>)}
            <a href={x} target="_blank" rel="noopener noreferrer" onClick={()=>report("x_intent")}>Post on X ↗</a>
            <a href={linkedIn} target="_blank" rel="noopener noreferrer" onClick={()=>report("linkedin_intent")}>LinkedIn ↗</a>
          </div>
          <div className="share-head">
            <label htmlFor="post-text">{copyFallback === "link" ? "Report link" : "Suggested post"}</label>
            <button type="button" onClick={()=>copy(true)}>{feature ? "Copy post + link" : "Copy post"}</button>
          </div>
          <textarea id="post-text" readOnly value={copyFallback === "link" ? link : feature && !copyFallback ? text : post}
            rows={4} onFocus={e=>e.currentTarget.select()} />
          <div className="share-foot">
            <span role="status">{status || (feature &&
              <a href={feature.source.url} target="_blank" rel="noopener noreferrer">{feature.source.company} · {feature.asOf} ↗</a>)}</span>
            {native && <button type="button" onClick={share}>More options…</button>}
          </div>
        </div>
      </dialog>
    </>
  );
}
