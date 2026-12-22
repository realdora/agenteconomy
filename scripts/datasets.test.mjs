import { test } from "node:test";
import assert from "node:assert/strict";
import { builtPath, checkDatasets } from "./check-datasets.mjs";

const csv = "https://agenteconomy.to/research/test/evidence.csv";
const valid = {
  "@type": "Dataset", name: "Study data", description: "Published data and methods for this particular research study.",
  creator: { "@type": "Organization", name: "AgentEconomy" }, license: "https://agenteconomy.to/data/usage-v1#test",
  distribution: { contentUrl: csv, encodingFormat: "text/csv" },
};
const run = (row,expected) => checkDatasets(new Map([
  ["/data/usage-v1", '<h2 id="test">Study</h2>'],
  ["/research/test", '<a href="' + csv + '"></a><script type="application/ld+json">' +
    JSON.stringify({"@graph":[{"@type":"DataCatalog",dataset:[row]}]}) + "</script>"]
]), expected);
test("check the rendered datasets inside nested catalogs", () => {
  assert.deepEqual(run(valid),{pages:2,datasets:1,csv:1});
  for (const field of ["creator","name","license","description"]) assert.throws(() => run({...valid,[field]:undefined}),new RegExp(field));
  for (const license of ["https://agenteconomy.to/about",valid.license+"-missing","free"]) assert.throws(() => run({...valid,license}), /license/);
  assert.throws(() => run({...valid,creator:{"@type":"Organization"}}), /creator/);
  assert.throws(() => run({...valid,distribution:null}), /No matching Dataset/);
  assert.throws(() => run(valid,["/data missing"]), /Missing Dataset distribution/);
});

test("finds prerendered files in the local and Vercel build layouts", () => {
  assert.equal(builtPath("app/data.html"), "data.html");
  assert.equal(builtPath("route-cache/APP_PAGE/7fea87/$/data.html"), "data.html");
  assert.equal(builtPath("route-cache/APP_ROUTE/c0ac48/$/research/ucp-adoption/evidence.csv.body"), "research/ucp-adoption/evidence.csv.body");
  assert.equal(builtPath("pages/404.html"), undefined);
});
