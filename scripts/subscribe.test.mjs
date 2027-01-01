// Run with Node 24. Only a mock delivery function may receive these test inputs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/subscribe/route.ts";

const origin = "https://agenteconomy.to";
const draft = { email: "Reader@Example.org", source: "report" };

function request(payload = draft, headers = {}) {
  return new Request("https://agenteconomy.to/api/subscribe", {
    method: "POST",
    headers: { origin, "content-type": "application/json", ...headers },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
}

test("validates origin, payload, preview fallback and Resend Audience contact creation", async t => {
  const calls = [];
  let provider = () => Response.json({ object: "contact", id: "contact_123" });
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    calls.push({ url, ...opts });
    return provider();
  });

  const keys = ["NODE_ENV", "VERCEL_ENV", "SUBSCRIBE_RESEND_KEY", "SUBSCRIBE_AUDIENCE_ID"];
  const old = Object.fromEntries(keys.map(k => [k, process.env[k]]));
  t.after(() => {
    for (const k of keys) {
      if (old[k] === undefined) delete process.env[k];
      else process.env[k] = old[k];
    }
  });

  // Local dev preview succeeds cleanly without live Resend credentials.
  process.env.NODE_ENV = "development";
  delete process.env.VERCEL_ENV;
  delete process.env.SUBSCRIBE_RESEND_KEY;
  delete process.env.SUBSCRIBE_AUDIENCE_ID;
  const localRes = await POST(request(draft, { origin: "http://127.0.0.1:5174" }));
  assert.equal(localRes.status, 202);
  assert.deepEqual(await localRes.json(), { subscribed: true, preview: true });
  assert.equal(calls.length, 0);

  // Preview deployments without production env never accept or forward contacts.
  process.env.NODE_ENV = "production";
  process.env.VERCEL_ENV = "preview";
  process.env.SUBSCRIBE_RESEND_KEY = "re_test_only";
  process.env.SUBSCRIBE_AUDIENCE_ID = "aud_test_123";
  assert.equal((await POST(request())).status, 503);
  assert.equal((await POST(request(draft, { origin: "http://127.0.0.1:5174" }))).status, 403);

  // Production checks origin, content-type, payload bounds, schema and honeypot.
  process.env.VERCEL_ENV = "production";
  assert.equal((await POST(request(draft, { origin: "https://evil.example" }))).status, 403);
  assert.equal((await POST(request(draft, { origin: "null" }))).status, 403);
  assert.equal((await POST(request(draft, { "content-type": "text/plain" }))).status, 415);
  assert.equal((await POST(request("x".repeat(5000)))).status, 413);

  for (const bad of [
    "{",
    {},
    { email: "not-an-email" },
    { email: "reader@example.org", fax: "bot" },
    { email: "reader@example.org", source: "unknown" },
    { email: "reader@example.org", extra: true },
  ]) {
    assert.equal((await POST(request(bad))).status, 400);
  }
  assert.equal(calls.length, 0);

  // Valid production submission creates an unsubscribed=false contact in Resend Audience.
  const res = await POST(request({ email: "  Reader@Example.org ", source: "research", fax: "" }));
  assert.equal(res.status, 202);
  assert.deepEqual(await res.json(), { subscribed: true });
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.resend.com/audiences/aud_test_123/contacts");
  assert.deepEqual(JSON.parse(calls[0].body), {
    email: "reader@example.org",
    unsubscribed: false,
  });

  // Idempotency key is deterministic per normalized email.
  const res2 = await POST(request({ email: "reader@example.org" }));
  assert.equal(res2.status, 202);
  assert.equal(calls[0].headers["Idempotency-Key"], calls[1].headers["Idempotency-Key"]);

  // Upstream failure modes map to 502 / 429 cleanly.
  provider = () => Response.json({});
  assert.equal((await POST(request())).status, 502);
  provider = () => { throw new Error("network"); };
  assert.equal((await POST(request())).status, 502);
  provider = () => new Response(null, { status: 429 });
  assert.equal((await POST(request())).status, 429);
});
