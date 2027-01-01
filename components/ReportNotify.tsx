"use client";

import { useState, type FormEvent } from "react";

type ReportNotifyProps = {
  nextMonth?: string; // e.g. "December 2026"
  kind?: "report" | "research";
};

export function ReportNotify({ nextMonth, kind = "report" }: ReportNotifyProps) {
  const [email, setEmail] = useState("");
  const [fax, setFax] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");

  const monthOnly = nextMonth ? nextMonth.split(" ")[0] : null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || state === "sending") return;
    setState("sending");
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed, source: kind, fax }),
      });
      if (res.ok) {
        setState("done");
        setEmail("");
      } else {
        setState("error");
      }
    } catch {
      setState("error");
    }
  }

  return (
    <aside className="ae-notify" id="notify" aria-labelledby={`notify-heading-${kind}`}>
      <div className="ae-notify-head">
        <div className="ae-notify-kicker">Updates</div>
        <h2 id={`notify-heading-${kind}`}>
          {monthOnly ? (
            <>Get the <em>{monthOnly}</em> report</>
          ) : (
            <>Get notified of <em>new data</em></>
          )}
        </h2>
      </div>

      <div className="ae-notify-body">
        <p>
          {nextMonth
            ? `Want to see where the numbers land next? Leave your email to get notified as soon as the ${nextMonth} report closes, plus new research studies.`
            : "Leave your email to get a note when we publish a new research study or the next monthly report."}
        </p>

        {state === "done" ? (
          <p className="ae-notify-done" role="status">
            <span>✓</span>
            {nextMonth
              ? `You’re on the list — we’ll send a note when the ${nextMonth} report is published.`
              : "You’re on the list — we’ll send a note when our next study or monthly report is out."}
          </p>
        ) : (
          <form className="ae-notify-form" onSubmit={onSubmit}>
            <input
              type="email"
              name="email"
              required
              maxLength={254}
              autoComplete="email"
              placeholder="you@company.com"
              aria-label="Email address"
              value={email}
              onChange={e => {
                setEmail(e.target.value);
                if (state === "error") setState("idle");
              }}
            />
            <input
              type="text"
              name="fax"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              hidden
              value={fax}
              onChange={e => setFax(e.target.value)}
            />
            <button type="submit" disabled={state === "sending"}>
              {state === "sending" ? "Saving…" : "Notify me"}
            </button>
          </form>
        )}

        {state === "error" && (
          <p className="ae-notify-error" role="alert">
            Could not save right now. Please check the address or use the <a href="/feed.xml">RSS feed</a>.
          </p>
        )}

        <div className="ae-notify-meta">
          <span>1–2 emails a month, frozen figures &amp; new studies only.</span>
          <a href="/feed.xml">RSS feed →</a>
        </div>
      </div>
    </aside>
  );
}
