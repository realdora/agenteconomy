import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const entries = JSON.parse(readFileSync(new URL("../content/stats-guide-2026-12.json", import.meta.url), "utf8"));

test("the December edition has permanent question links and only public editorial fields", () => {
  assert.equal(entries.length, 26);
  assert.equal(new Set(entries.map(q => q.slug)).size, 26);
  entries.forEach((q, i) => {
    assert.equal(q.anchor, "q" + String(i + 1).padStart(2, "0"));
    assert.deepEqual(Object.keys(q).filter(k => k !== "table").sort(), [
      "anchor", "fields", "label", "method", "paragraphs", "period", "question", "slug", "sources", "topic"
    ]);
    assert.ok(q.question.endsWith("?") && q.paragraphs.length && q.sources.length);
    assert.ok(q.method.length && q.period.length && q.fields.length);
    for (const paragraph of [...q.paragraphs, q.method]) {
      assert.equal(paragraph.split("**").length % 2, 1);
      assert.doesNotMatch(paragraph, / \| /);
    }
    for (const s of q.sources) {
      assert.deepEqual(Object.keys(s).sort(), ["label","url"]);
      assert.equal(new URL(s.url).protocol, "https:");
    }
  });
  const tables = entries.filter(q => q.table);
  assert.equal(tables.length, 1);
  assert.equal(tables[0].table.length, 10);
  assert.ok(tables[0].table.every(row => row.length === 3));
});
