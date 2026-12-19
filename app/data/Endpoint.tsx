"use client";

import { useState } from "react";

export function Endpoint({ label, url }: { label: string; url: string }) {
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Copied");
    } catch {
      setStatus("Select the address above to copy it.");
    }
  }

  return (
    <div className="min-w-0 py-4">
      <div className="flex items-center justify-between gap-3 mb-2">
        <h3 className="font-medium">{label}</h3>
        <button type="button" className="text-sm text-[var(--green)] underline underline-offset-4 py-2"
          onClick={copy} onBlur={() => setStatus("")} aria-label={"Copy " + label + " URL"}>
          {status === "Copied" ? "Copied" : "Copy URL"}
        </button>
      </div>
      <code className="block select-all text-[13px] leading-relaxed [overflow-wrap:anywhere]">{url}</code>
      <span role="status" className={status.startsWith("Select") ? "block mt-1 text-sm" : "sr-only"}>{status}</span>
    </div>
  );
}
