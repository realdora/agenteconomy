import { createHash } from "node:crypto";
import { z } from "zod";

const dashboard = "https://dashboard.agenteconomy.to";
const maxBytes = 16 * 1024;
const headers = {
  "Access-Control-Allow-Origin": dashboard,
  "Access-Control-Allow-Methods": "OPTIONS, POST",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store",
  Vary: "Origin",
};

function reply(status: number) {
  return Response.json({ received: status === 202 }, { status, headers });
}

export function OPTIONS(request: Request) {
  if (request.headers.get("origin") !== dashboard) return reply(403);
  return new Response(null, { status: 204, headers });
}

// Treat the URL only as text for human review. Never fetch a submitted page.
const suggestion = z.object({
  source: z.string().trim().min(1).max(120).regex(/^[^\r\n\0]+$/),
  url: z.string().trim().max(2048).refine(value => {
    if (!value) return true;
    try {
      const link = new URL(value);
      return ["https:", "http:"].includes(link.protocol) && link.hostname.includes(".")
        && !link.username && !link.password && !/\s/.test(value);
    } catch { return false; }
  }).default(""),
  email: z.string().trim().max(254).email().or(z.literal("")).default(""),
  notes: z.string().trim().max(1500).default(""),
  fax: z.literal("").optional(), // Hidden field for automated form spam.
}).strict();

// Best effort per warm instance. Keep the delivery account separate from alerts.
const counts = new Map<string, number>();
let start = Date.now(), attempts = 0;
function limited(request: Request) {
  if (Date.now() - start >= 600_000) {
    counts.clear();
    attempts = 0;
    start = Date.now();
  }
  const ip = request.headers.get("x-real-ip") || "unknown";
  const count = counts.get(ip) || 0;
  if (count >= 5 || attempts >= 25) return true;
  counts.set(ip, count + 1);
  attempts++;
  return false;
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== dashboard) return reply(403);
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return reply(415);
  if (Number(request.headers.get("content-length")) > maxBytes) return reply(413);
  const reader = request.body?.getReader();
  if (!reader) return reply(400);
  const bytes = new Uint8Array(maxBytes);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.length > bytes.length - length) {
        await reader.cancel();
        return reply(413);
      }
      bytes.set(value, length);
      length += value.length;
    }
  } catch { return reply(400); }
  let body: unknown;
  try { body = JSON.parse(new TextDecoder().decode(bytes.subarray(0, length))); }
  catch { return reply(400); }
  const data = suggestion.safeParse(body);
  if (!data.success) return reply(400);

  const { VERCEL_ENV, SOURCE_INBOX, SOURCE_FROM, SOURCE_RESEND_KEY } = process.env;
  if (VERCEL_ENV !== "production" || !SOURCE_INBOX || !SOURCE_FROM || !SOURCE_RESEND_KEY) return reply(503);
  if (limited(request)) return reply(429);

  const { source, url, notes, email } = data.data;
  const text = [
    "New source submitted for review", "", "Source: " + source,
    ...(url ? ["Public link: " + url] : []),
    ...(email ? ["Contact: " + email] : []),
    ...(notes ? ["", notes] : []),
  ].join("\n");
  const key = createHash("sha256").update(text).digest("hex");
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: "Bearer " + SOURCE_RESEND_KEY, "Content-Type": "application/json",
        "Idempotency-Key": "source-" + key,
      },
      body: JSON.stringify({
        from: SOURCE_FROM, to: [SOURCE_INBOX], subject: "[AgentEconomy] Source suggestion", text,
      }),
    });
    if (response.status === 429) return reply(429);
    if (!response.ok || !(await response.json()).id) return reply(502);
    return reply(202);
  } catch { return reply(502); }
}
