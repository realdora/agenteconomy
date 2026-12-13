"use client";

import { useRef, useState } from "react";
import type { ShareDetails } from "@/lib/report-share";
import { trackUsage } from "@/lib/analytics-events";

export function ShareReport({ details }: { details: ShareDetails }) {
  const { month, title, text, url, image, alt, revision } = details;
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState("");
  const [native, setNative] = useState(false);
  const [failed, setFailed] = useState(false);
  const report = (action: string) => trackUsage("report_share", { month, action });
  const x = "https://twitter.com/intent/tweet?" + new URLSearchParams({ text, url });
  const linkedIn = "https://www.linkedin.com/sharing/share-offsite/?" + new URLSearchParams({ url });
  const post = text + "\n" + url;

  function open() {
    setStatus("");
    setNative(typeof navigator.share === "function");
    dialog.current?.showModal();
    report("open");
  }
  async function copy(summary: boolean) {
    try {
      await navigator.clipboard.writeText(summary ? post : url);
      setStatus(summary ? "Highlights and link copied" : "Link copied");
      report(summary ? "copy_post" : "copy_link");
    } catch {
      const field = dialog.current?.querySelector("textarea");
      if (field) {
        field.focus();
        field.setSelectionRange(summary ? 0 : post.length - url.length, post.length);
      }
      setStatus("Select Copy to copy the highlighted text.");
    }
  }
  async function share() {
    try {
      await navigator.share({ title, text, url });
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
      <dialog className="share-sheet" ref={dialog} aria-labelledby="share-title"
        onClick={e=>{if(e.target===e.currentTarget) dialog.current?.close();}}>
        <div className="share-content">
          <div className="share-head">
            <h2 id="share-title">Share this report</h2>
            <button type="button" aria-label="Close sharing" onClick={()=>dialog.current?.close()}>×</button>
          </div>
          {failed ? <p>Image unavailable. You can still share the report link.</p> :
            <img className="share-preview" loading="lazy" src={image} alt={alt} width={1200} height={630} onError={()=>setFailed(true)} />}
          <div className="share-options">
            <button type="button" className="copy-link" onClick={()=>copy(false)}>Copy link</button>
            {!failed && <a href={image} download={`agenteconomy-${month}-ed${revision}.png`} onClick={()=>report("download")}>Save image</a>}
            <a href={x} target="_blank" rel="noopener noreferrer" onClick={()=>report("x_intent")}>Post on X ↗</a>
            <a href={linkedIn} target="_blank" rel="noopener noreferrer" onClick={()=>report("linkedin_intent")}>LinkedIn ↗</a>
          </div>
          <div className="share-head">
            <label htmlFor="post-text">Suggested post</label>
            <button type="button" onClick={()=>copy(true)}>Copy post</button>
          </div>
          <textarea id="post-text" readOnly value={post} rows={4} onFocus={e=>e.currentTarget.select()} />
          <div className="share-foot">
            <span role="status">{status}</span>
            {native && <button type="button" onClick={share}>More options…</button>}
          </div>
        </div>
      </dialog>
    </>
  );
}
