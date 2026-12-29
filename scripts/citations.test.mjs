import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const load = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const { featured, coverage, media, community, reviewed } = JSON.parse(load("content/citations.json"));

test("featured marks identify eight distinct publications in the archive", () => {
  assert.deepEqual(featured, ["coinbase", "rothschild", "sygnum", "fireblocks", "weiss", "defiant", "insider", "eco"]);
  for (const id of [...featured, "cambrian"]) {
    const { logo } = [...coverage, ...media].find(item => item.id === id);
    assert.ok(logo.width > 0 && logo.height > 0);
    const file = load("public/edition/" + logo.file);
    assert.ok(file.length);
    if (logo.file.endsWith(".svg")) assert.doesNotMatch(file, /<script|<foreignObject|onload=|href=["']https?:/i);
  }
});

test("citations have original links, a metric note and accurate date labels", () => {
  const all = [...coverage, ...media, ...community];
  assert.equal(new Set(all.map(c => c.id)).size, all.length);
  assert.equal(new Set(all.map(c => c.url)).size, all.length);
  for (const item of all) {
    assert.match(item.id, /^[a-z0-9-]+$/);
    const url = new URL(item.url);
    assert.equal(url.protocol, "https:");
    assert.doesNotMatch(url.hostname, /(^|\.)agenteconomy\.to$/);
    assert.ok(item.publisher && item.title && item.note);
    assert.ok(!(item.updated && item.published));
    const date = item.updated ?? item.published;
    if (date) {
      assert.match(date, /^20\d\d-\d\d(-\d\d)?$/);
      assert.equal(new Date(date).toISOString().slice(0, date.length), date);
      assert.ok(date <= reviewed);
    } else assert.ok(community.includes(item));
  }
  assert.match(coverage.find(c => c.id === "cambrian").note, /ERC-8004/);
});

test("the asset manager links to its ERC-8004 footnote and the other additions stay in the directory", () => {
  const item = coverage.find(c => c.id === "rothschild");
  assert.equal(new URL(item.url).hostname, "am.eu.rothschildandco.com");
  assert.equal(item.published, "2026-12-08");
  assert.match(item.note, /Footnote 8.*ERC-8004/);
  for (const id of ["goat-network", "ai-token-insights", "sinapsi", "agents-welcome"]) {
    assert.ok([...coverage, ...media, ...community].some(c => c.id === id));
    assert.ok(!featured.includes(id));
  }
});

test("report links open the credited page and derivative coverage stays with its source", () => {
  const all = [...coverage, ...media, ...community];
  const links = all.flatMap(row => [row.url, ...(row.related?.links ?? []).map(l => l.url)]);
  assert.equal(links.length, new Set(links).size);
  for (const link of links) assert.equal(new URL(link).protocol, "https:");
  assert.match(coverage.find(c => c.id === "coinbase").url, /2027\.pdf#page=19$/);
  assert.match(coverage.find(c => c.id === "sygnum").url, /2027-FINALS-2\.pdf#page=20$/);
  assert.ok(media.find(c => c.id === "forkast").related.links.some(l => l.name === "Yahoo Finance"));
});

test("the two Coinbase marks share the two-color horizontal artwork, white in dark mode", () => {
  const logo = coverage.find(c => c.id === "coinbase").logo;
  assert.equal(logo.file, "coinbase-institutional.svg");
  const asset = load("public/edition/" + logo.file);
  assert.deepEqual([...asset.matchAll(/<path fill="(#[0-9A-F]+)"/g)].map(m => m[1]), ["#0052FF", "#071422"]);
  assert.match(asset, /viewBox="50 32\.5 111 9\.25"/);
  assert.deepEqual([logo.width, logo.height], [216, 18]);
  for (const file of ["components/landing/CitedBy.tsx", "app/citations/page.tsx"]) {
    assert.match(load(file), /src=\{citationLogo\(logo\.file\)\}/);
  }
  assert.match(load("app/styles/edition.css"), /\[data-theme=dark\] \.cite-coinbase img\{filter:brightness\(0\) invert\(1\)/);
});
