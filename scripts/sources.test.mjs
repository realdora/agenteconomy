// Run with Node 24. Only a mock delivery function may receive these test inputs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { OPTIONS, POST } from "../app/api/sources/route.ts";

const origin = "https://dashboard.agenteconomy.to";
const draft = { source: "Example", url: "https://example.org/report" };
function request(payload = draft, headers = {}) {
  return new Request("https://agenteconomy.to/api/sources", {
    method: "POST", headers: { origin, "content-type": "application/json", ...headers },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
}

test("only the dashboard can submit a checked suggestion to the fixed inbox", async t => {
  const calls = [];
  let provider = () => Response.json({ id: "local-test" });
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    calls.push({ url, ...opts });
    return provider();
  });
  const env = {
    SOURCE_FROM: "sender@example.org", SOURCE_INBOX: "owner@example.org",
    SOURCE_RESEND_KEY: "test-only", VERCEL_ENV: "preview",
  };
  const old = { ...process.env };
  t.after(() => {
    for (const k in env) {
      if (old[k] === undefined) delete process.env[k];
      else process.env[k] = old[k];
    }
  });
  Object.assign(process.env, env);
  assert.equal(OPTIONS(request()).headers.get("access-control-allow-origin"), origin);
  assert.equal(OPTIONS(request(draft, { origin: "https://example.com" })).status, 403);
  assert.equal((await POST(request())).status, 503);
  process.env.VERCEL_ENV = "production";
  delete process.env.SOURCE_INBOX;
  assert.equal((await POST(request())).status, 503);
  process.env.SOURCE_INBOX = env.SOURCE_INBOX;
  assert.equal((await POST(request(draft, { origin: "null" }))).status, 403);
  assert.equal((await POST(request(draft, { "content-type": "text/plain" }))).status, 415);
  assert.equal((await POST(request("x".repeat(17000)))).status, 413);
  for (const data of [
    "{", {}, { source: " " }, { source: "abc\n" + "foo" }, { url: "file:///test" },
    { url: "https://user:pass@example.org" }, { email: "invalid" }, { fax: "spam" },
    { url: "https://localhost" }, { notes: "x".repeat(1501) }, { to: "other@example.org" },
  ]) {
    const input = typeof data === "string" ? data : Object.keys(data).length ? { ...draft, ...data } : data;
    assert.equal((await POST(request(input))).status, 400);
  }
  assert.equal(calls.length, 0);
  const fields = { ...draft, notes: "Monthly totals", email: "contact@example.org", fax: "" };
  const res = await POST(request(fields));
  assert.equal(res.status, 202);
  assert.deepEqual(await res.json(), { received: true });
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(calls[0].url, "https://api.resend.com/emails");
  const mail = JSON.parse(calls[0].body);
  assert.deepEqual(mail.to, [env.SOURCE_INBOX]);
  assert.equal(mail.from, env.SOURCE_FROM);
  assert.equal(mail.html, undefined);
  for (const value of Object.values(fields)) assert.ok(mail.text.includes(value));
  await POST(request(fields));
  assert.equal(calls[0].headers["Idempotency-Key"], calls[1].headers["Idempotency-Key"]);
  provider = () => Response.json({});
  assert.equal((await POST(request())).status, 502);
  provider = () => { throw Error("offline"); };
  assert.equal((await POST(request())).status, 502);
  provider = () => new Response(null, { status: 429 });
  assert.equal((await POST(request())).status, 429);
  assert.equal((await POST(request())).status, 429);
  assert.equal(calls.length, 5);

  // Use a separate limiter bucket. A name alone should always produce the
  // same review email, whether optional fields were omitted or left blank.
  provider = () => Response.json({ id: "local-name-only" });
  const headers = { "x-real-ip": "192.0.2.1" };
  for (const extra of [{}, { url: "", email: "", notes: "" }, { url: "   " }]) {
    const response = await POST(request({ source: "  Example  ", ...extra }, headers));
    assert.equal(response.status, 202);
    const message = JSON.parse(calls.at(-1).body);
    assert.deepEqual(message.to, [env.SOURCE_INBOX]);
    assert.equal(message.text, "New source submitted for review\n\nSource: Example");
    assert.equal(calls.at(-1).headers["Idempotency-Key"], calls[5].headers["Idempotency-Key"]);
  }
  assert.equal((await POST(request({ source: "  " }, headers))).status, 400);
  assert.equal(calls.length, 8);
});
