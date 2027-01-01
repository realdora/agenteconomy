import { createHash } from "node:crypto";
import { z } from "zod";

const site = "https://agenteconomy.to";
const maxBytes = 4 * 1024;
const headers = { "Cache-Control": "no-store" };

function reply(status: number, extra: Record<string, unknown> = {}) {
  return Response.json({ subscribed: status === 202, ...extra }, { status, headers });
}

const subscription = z.object({
  email: z.string().trim().min(3).max(254).email(),
  source: z.enum(["report", "research"]).default("report"),
  fax: z.literal("").optional(), // Hidden field for automated form spam.
}).strict();

// Best effort per warm instance.
const counts = new Map<string, number>();
let windowStart = Date.now(), totalAttempts = 0;

function limited(request: Request) {
  if (Date.now() - windowStart >= 600_000) {
    counts.clear();
    totalAttempts = 0;
    windowStart = Date.now();
  }
  const ip = request.headers.get("x-real-ip") || "unknown";
  const count = counts.get(ip) || 0;
  if (count >= 6 || totalAttempts >= 40) return true;
  counts.set(ip, count + 1);
  totalAttempts++;
  return false;
}

function allowedOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin === site) return true;
  if (
    process.env.NODE_ENV === "development" &&
    process.env.VERCEL_ENV !== "production" &&
    origin !== null &&
    /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)
  ) {
    return true;
  }
  return false;
}

export async function POST(request: Request) {
  if (!allowedOrigin(request)) return reply(403);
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
  } catch {
    return reply(400);
  }

  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(bytes.subarray(0, length)));
  } catch {
    return reply(400);
  }

  const parsed = subscription.safeParse(raw);
  if (!parsed.success) return reply(400);

  const { VERCEL_ENV, NODE_ENV, SUBSCRIBE_RESEND_KEY, SUBSCRIBE_AUDIENCE_ID } = process.env;
  if (!SUBSCRIBE_RESEND_KEY || !SUBSCRIBE_AUDIENCE_ID) {
    if (NODE_ENV === "development" && !VERCEL_ENV) {
      return reply(202, { preview: true });
    }
    return reply(503);
  }
  if (VERCEL_ENV !== "production") return reply(503);
  if (limited(request)) return reply(429);

  const email = parsed.data.email.toLowerCase();
  const key = createHash("sha256").update(email).digest("hex");

  try {
    const response = await fetch(
      `https://api.resend.com/audiences/${encodeURIComponent(SUBSCRIBE_AUDIENCE_ID)}/contacts`,
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        headers: {
          Authorization: "Bearer " + SUBSCRIBE_RESEND_KEY,
          "Content-Type": "application/json",
          "Idempotency-Key": "sub-" + key,
        },
        body: JSON.stringify({ email, unsubscribed: false }),
      },
    );
    if (response.status === 429) return reply(429);
    if (!response.ok || !(await response.json()).id) return reply(502);
    return reply(202);
  } catch {
    return reply(502);
  }
}
