import { createHash } from "node:crypto";
import { feeds } from "./public-feeds.mjs";

// Keep each public file on its own CDN route. Counts include cache hits.
// There is no per-visitor event or second request for analytics.
/** @param {string} file */
export function feedHandler(file) {
  /** @param {Request} request */
  return request => serve(request, file);
}

/** @param {Request} request @param {string} file */
async function serve(request, file) {
  const policy = feeds.get(file);
  if (!policy || process.env.AE_USE_STAGED_FEEDS === "1") {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const headers = new Headers({ "Cache-Control": "no-store", Vary: "Accept-Encoding" });
  if (policy.cors) headers.set("Access-Control-Allow-Origin", "*");
  try {
    // No visitor headers, credentials, query parameters or redirects upstream.
    // Fetch decodes any transport encoding even if the origin ignores identity.
    // Keep the decoded bytes and build fresh representation headers for them.
    const response = await fetch("https://dashboard.agenteconomy.to/" + file, {
      headers: { "Accept-Encoding": "identity" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (response.status !== 200 || !/^application\/json(?:;|$)/i.test(response.headers.get("content-type") ?? "")) {
      await response.body?.cancel();
      throw new Error("Missing feed");
    }
    const body = await response.arrayBuffer();
    const data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
    if (policy.field ? data?.[policy.field] == null : !Array.isArray(data)) {
      throw new Error("Unexpected feed type");
    }
    const tag = '"' + createHash("sha256").update(new Uint8Array(body)).digest("hex") + '"';
    headers.set("ETag", tag);
    headers.set("Content-Type", "application/json; charset=utf-8");
    // Prevent intermediary transformations. Cache the normalized response only.
    headers.set("Cache-Control", "public, max-age=0, must-revalidate, no-transform");
    if (file === "web-sources.json") headers.set("Vercel-Cache-Tag", "ae-web-sources");
    headers.set("Vercel-CDN-Cache-Control", policy.cors
      ? "public, s-maxage=300, stale-while-revalidate=600, no-transform"
      : "public, s-maxage=60, no-transform");
    const matches = request.headers.get("if-none-match")?.split(",")
      .some(value => value.trim() === "*" || value.trim().replace(/^W\//, "") === tag);
    if (matches) return new Response(null, { status: 304, headers });
    headers.set("Content-Length", String(body.byteLength));
    return new Response(request.method === "HEAD" ? null : body, { headers });
  } catch {
    return Response.json({ error: "Feed temporarily unavailable" }, { status: 502, headers });
  }
}
