// Node 24. A loopback origin deliberately ignores Accept-Encoding: identity.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { brotliCompressSync } from "node:zlib";
import { GET, HEAD } from "../app/api/feeds/data.json/route.ts";
import { feedHandler } from "../lib/serve-feed.mjs";
import { feeds } from "../lib/public-feeds.mjs";
import config from "../next.config.mjs";

const url = "https://agenteconomy.to/data.json?file=elsewhere";

test("root API paths are fixed and share the same local handler", async () => {
  const paths = (await config.rewrites()).map(({source, destination}) => {
    assert.equal(destination, "/api/feeds" + source);
    return source;
  });
  assert.deepEqual(paths.sort(), ["/commerce-disclosures.json", "/coverage-extensions.json",
    "/data.json", "/monthly-reports.json", "/tempo-data.json", "/web-sources.json"]);
});

test("plain download, HEAD and conditional reads survive a Brotli upstream response", async t => {
  const body = Buffer.from('{"x402":{"totalTxs":123},"note":"€"}\n');
  const bytes = brotliCompressSync(body);
  const server = createServer((req, res) => {
    res.writeHead(200, {
      "Content-Type":"application/json", "Content-Encoding":"br",
      "Content-Length":bytes.length, "Set-Cookie":"untrusted=1", ETag:'"origin"',
    });
    res.end(bytes);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const rawFetch = globalThis.fetch;
  const calls = [];
  t.mock.method(globalThis, "fetch", (target, init) => {
    calls.push({target, init});
    return rawFetch("http://127.0.0.1:" + server.address().port, init);
  });
  const result = await GET(new Request(url, {headers: {cookie:"private=1"}}));
  assert.equal(result.status, 200);
  assert.deepEqual(Buffer.from(await result.arrayBuffer()), body);
  assert.equal(result.headers.get("content-encoding"), null);
  assert.equal(result.headers.get("content-length"), String(body.length));
  assert.equal(result.headers.get("set-cookie"), null);
  assert.equal(result.headers.get("access-control-allow-origin"), "*");
  assert.match(result.headers.get("cache-control"), /no-transform/);
  const etag = result.headers.get("etag");
  assert.notEqual(etag, '"origin"');
  const head = await HEAD(new Request(url, {method:"HEAD"}));
  assert.equal(head.headers.get("etag"), etag);
  assert.equal(head.headers.get("content-length"), String(body.length));
  assert.equal(await head.text(), "");
  const cached = await GET(new Request(url, {headers:{"if-none-match":"W/" + etag}}));
  assert.equal(cached.status, 304);
  assert.equal(await cached.text(), "");
  for (const {target, init} of calls) {
    assert.equal(target, "https://dashboard.agenteconomy.to/data.json");
    assert.deepEqual(init.headers, {"Accept-Encoding":"identity"});
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
  }
});

test("unknown files, bad payloads, errors and timeouts cannot be cached as JSON feeds", async t => {
  const failing = t.mock.method(globalThis, "fetch", async () => { throw Error("offline"); });
  for (const file of ["../data.json","tempo-data.json/../data.json","https://example.org", "constructor"]) {
    assert.equal((await feedHandler(file)(new Request(url))).status, 404);
  }
  assert.equal(failing.mock.callCount(), 0);
  for (const response of [null, new Response("html"), Response.json({error:"failed"}),
    new Response("{", {headers:{"Content-Type":"application/json"}}),
    Response.json({x402:{}}, {status:206}),Response.json({x402:{}}, {status:503})]) {
    if (response) failing.mock.mockImplementation(async () => response);
    const r = await GET(new Request(url));
    assert.equal(r.status, 502);
    assert.equal(r.headers.get("cache-control"), "no-store");
    assert.equal(r.headers.get("vercel-cdn-cache-control"), null);
  }
});

test("every fixed route serves only its own feed and preserves its cache policy", async t => {
  for (const [file, policy] of feeds) {
    const {GET, HEAD} = await import("../app/api/feeds/" + file + "/route.ts");
    const mock = t.mock.method(globalThis, "fetch", async () =>
      Response.json(policy.field ? { [policy.field]: 1 } : []));
    try {
      const r = await GET(new Request(url), {params:Promise.resolve({file:"other.json"})});
      assert.equal(r.status, 200);
      assert.equal(mock.mock.callCount(), 1);
      assert.equal(mock.mock.calls[0].arguments[0], "https://dashboard.agenteconomy.to/" + file);
      assert.equal(r.headers.get("access-control-allow-origin"), policy.cors ? "*" : null);
      assert.match(r.headers.get("vercel-cdn-cache-control"), policy.cors ? /s-maxage=300/ : /s-maxage=60/);
      assert.equal(HEAD, GET);
    } finally { mock.mock.restore() }
  }
});
