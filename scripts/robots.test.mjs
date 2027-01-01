import assert from "node:assert/strict";
import test from "node:test";
import robots from "../app/robots.ts";
import { feeds } from "../lib/public-feeds.mjs";

const { rules, sitemap } = robots();
const search = rules.find(rule => rule.userAgent.includes("Googlebot"));

test("only web search crawlers get the service exclusions", () => {
  assert.equal(sitemap, "https://agenteconomy.to/sitemap.xml");
  assert.deepEqual(search.userAgent, ["Googlebot", "bingbot"]);
  assert.equal(search.allow, "/");
  assert.deepEqual(rules.filter(rule => rule !== search), [{ userAgent: "*", allow: "/" }]);
});

// These rules use only literal prefixes and the end-of-URL anchor.
function excluded(path) {
  return search.disallow.some(rule => rule.endsWith("$")
    ? path === rule.slice(0, -1) : path.startsWith(rule));
}

test("bare and parameterized service URLs stay out of web crawls", () => {
  for (const path of ["/api/mcp", "/api/message", "/api/sse", "/api/sources", "/api/subscribe"]) {
    for (const suffix of ["", "/", "?via=chatgpt", "?via=claude", "?via=gemini", "/?v=1"]) {
      assert.equal(excluded(path + suffix), true, path + suffix);
    }
    assert.equal(excluded(path + "-guide"), false, path);
  }
});

test("pages, feeds, discovery files and verification paths stay accessible", () => {
  for (const path of [
    "/", "/data", "/data/usage-v1", "/research", "/stats/x402-transactions",
    "/learn", "/reports", "/agentic-commerce", "/feed.xml", "/sitemap.xml", "/openapi.json", "/llms.txt",
    "/.well-known/mcp-registry-auth", "/.well-known/openai-apps-challenge",
    "/.well-known/google-connected-apps", "/_next/static/main.js",
    ...Array.from(feeds.keys()).flatMap(file => ["/" + file, "/api/feeds/" + file]),
  ]) assert.equal(excluded(path), false, path);
});
