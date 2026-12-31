// Shared fetch for the published feeds (data.json / web-sources.json).
//
// Every feed read goes through here so a hung upstream cannot stall an ISR
// regeneration indefinitely. A timeout rejects like any other failed read.
//
// Why a raced timer instead of AbortSignal: Next.js treats a `signal` on fetch
// as an explicit opt-out of request deduplication — see the guard at the top of
// `next/src/server/lib/dedupe-fetch.ts`, which passes any signal-bearing call
// straight to the unpatched fetch. A page and its metadata often read the same
// feed, and that dedupe collapses them into one request. Adding a signal would
// multiply real upstream traffic. Racing a timer keeps the dedupe and the data
// cache intact.
//
// The tradeoff is that a timed-out request's socket is left to the runtime
// rather than aborted. That is acceptable here: the platform reclaims it, and
// the render — the thing we actually need unblocked — proceeds immediately.

const FEED_REVALIDATE_SECONDS = 3600;
const FEED_TIMEOUT_MS = 8000;

export function fetchFeed(url: string, revalidate: number = FEED_REVALIDATE_SECONDS): Promise<Response> {
  // Only for paired previews. Render pages with the same snapshot served by
  // the JSON endpoints, without forwarding Preview credentials to other hosts.
  if (process.env.AE_USE_STAGED_FEEDS === "1") {
    const { pathname } = new URL(url);
    if (!/^\/(data|monthly-reports|web-sources|tempo-data|commerce-disclosures|coverage-extensions)\.json$/.test(pathname)) {
      return Promise.reject(new Error("Unknown snapshot"));
    }
    return import("node:fs/promises")
      .then(({ readFile }) => readFile(process.cwd() + "/public" + pathname, "utf8"))
      .then(body => new Response(body, { headers: { "Content-Type": "application/json" } }));
  }
  // Dashboard publication invalidates this feed independently. Keep a short
  // fallback for missed callbacks without reducing unrelated feed lifetimes.
  const next = url === "https://dashboard.agenteconomy.to/web-sources.json"
    ? { revalidate: Math.min(revalidate, 300), tags: ["ae-web-sources"] }
    : { revalidate };
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    fetch(url, { next }),
    new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`feed timeout after ${FEED_TIMEOUT_MS}ms: ${url}`)),
        FEED_TIMEOUT_MS,
      );
    }),
  ]).finally(() => clearTimeout(timer));
}
