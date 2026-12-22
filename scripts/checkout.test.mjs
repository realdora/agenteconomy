import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { screening, researchSurvey, comparisonMultiple, minimumComparisonOnly, before, after, september, gap, conversionPoints, spendPoints, ordersIndex, execution, premium } from "../lib/checkout-analysis.ts";
test("shopping comparisons use a common denominator and allow maximum overlap", () => {
  assert.equal(comparisonMultiple.toFixed(1), "4.1");
  assert.equal((researchSurvey.later - researchSurvey.earlier).toFixed(1), "14.1");
  assert.equal(minimumComparisonOnly.toFixed(1), "75.8");
  // Even allowing for rounding to the nearest 0.1 point, the lower bound is over 75%.
  assert.ok(1 - (screening.automatic + 0.05) / (screening.comparison - 0.05) > 0.75);
});
test("checkout study separates the two within-source comparisons", () => {
  assert.deepEqual([before, after, september].map(d => premium(d.spend)), [15,18,-4]);
  assert.equal(premium(ordersIndex), 14);
  assert.equal(Math.round(gap), 68);
  assert.equal(conversionPoints.toFixed(1), "64.2");
  assert.equal(spendPoints.toFixed(1), "3.8");
  const independently = 50 * (before.conversion + after.conversion) * (after.spend - before.spend);
  assert.ok(Math.abs(spendPoints - independently) < 1e-10);
  assert.deepEqual([before,after].map(d => (100*(after.conversion-before.conversion)*d.spend).toFixed(1)),["63.5","64.9"]);
});
test("pilot and completion counts reconcile to the frozen evidence", () => {
  const rows = JSON.parse(readFileSync(new URL("../content/checkout-2026-12.json",import.meta.url),"utf8"));
  assert.equal(rows.length,7);
  assert.equal(new Set(rows.map(r=>r.company)).size,5);
  const cases = rows.filter(r=>r.group==="action");
  assert.deepEqual(cases.map(r=>r.id).sort(),Object.keys(execution).sort());
  assert.equal(new Set(cases.map(r=>r.company)).size,2);
  assert.equal(cases.filter(r=>r.id!=="bill").length,2);
});
