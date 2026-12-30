// Run against a local build with the same six staged feeds used for Preview.
// No external queries or credentials. An unrecognized slug/month must never return the latest value.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { feeds } from "../lib/public-feeds.mjs";

const origin = new URL(process.argv[2] ?? "http://127.0.0.1:5174");
assert.equal(origin.hostname, "127.0.0.1");
const registry = JSON.parse(await readFile(new URL("../server.json", import.meta.url)));
const client = new Client({ name: "agent-economy-contract-test", version: "1.0.0" });
const call = async (name, args = {}) => {
  const result = await client.callTool({ name, arguments: args });
  assert(!result.isError, name + " " + JSON.stringify(args) + " " + result.content[0]?.text);
  return JSON.parse(result.content[0].text);
};
const get = async (path) => {
  const res = await fetch(new URL(path, origin), {redirect:"error"});
  assert.equal(res.status, 200, path);
  return res;
};
try {
  assert.deepEqual(registry.remotes, [{type:"streamable-http",url:"https://agenteconomy.to/api/mcp"}]);
  // Crawling policy must not turn protocol requests into HTML or redirects.
  for (const suffix of ["", "?via=chatgpt", "?via=claude", "?via=gemini"]) {
    const probe = await fetch(new URL("/api/mcp" + suffix, origin), {
      headers: { Accept: "text/event-stream" }, redirect: "error",
    });
    assert.equal(probe.status, 405, suffix);
    assert.equal((await probe.json()).jsonrpc, "2.0");
  }
  const [icon] = registry.icons;
  const iconUrl = new URL(icon.src);
  assert.equal(iconUrl.origin, new URL(registry.remotes[0].url).origin);
  const image = await get(iconUrl.pathname);
  assert.equal(icon.mimeType, "image/png");
  assert.equal(image.headers.get("content-type"), icon.mimeType);
  const png = Buffer.from(await image.arrayBuffer());
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.deepEqual(icon.sizes, [`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`]);
  await client.connect(new StreamableHTTPClientTransport(new URL("/api/mcp", origin)));
  assert.equal(client.getServerVersion().version, registry.version);
  await client.ping();
  const {tools} = await client.listTools();
  assert.match(client.getInstructions() ?? "", /do not call any AgentEconomy tool/i);
  const monthly = tools.find(t=>t.name==="get_monthly_report");
  assert.match(monthly?.description ?? "", /read, cite, summarize or compare/i);
  assert.match(monthly?.description ?? "", /do not call.*edit.*replace.*republish/i);
  assert.deepEqual(Object.keys(monthly.inputSchema.properties), ["month"]);
  // Directory formatting must never change a tool's function or leak to other callers.
  await Promise.all(["claude", "chatgpt", "gemini", "claude&via=chatgpt"].map(async via => {
    const other = new Client({ name: "profile-check", version: "1.0.0" });
    try {
      await other.connect(new StreamableHTTPClientTransport(new URL("/api/mcp?via=" + via, origin)));
      const actual = (await other.listTools()).tools;
      if (via !== "claude") {
        assert.deepEqual(actual, tools);
        assert.equal(other.getInstructions(), client.getInstructions());
        return;
      }
      assert.match(other.getInstructions(), /public research data only/);
      assert.equal(actual.length, tools.length);
      for (const [i, t] of actual.entries()) {
        assert.equal(t.annotations.title, t.title);
        assert.doesNotMatch(t.description, /explain|do not call|check each|use only/i);
        const base = tools[i];
        assert.deepEqual(t, {
          ...base, description: t.description, annotations: { ...base.annotations, title: base.title }
        });
      }
      assert.match(actual.find(t=>t.name==="get_monthly_report").description, /frozen edition/);
    } finally {
      await other.close();
    }
  }));
  const dataPage = await (await get("/data")).text();
  const llms = await (await get("/llms.txt")).text();
  for (const t of tools) {
    assert(t.annotations?.readOnlyHint && !t.annotations?.destructiveHint);
    assert(dataPage.includes(t.name) && llms.includes(t.name), t.name);
  }
  const spec = await (await get("/openapi.json")).json();
  const catalog = await call("list_feeds");
  const paths = [...feeds.keys()].map(f=>"/"+f).sort();
  assert.deepEqual(catalog.feeds.map(x=>new URL(x.url).pathname).sort(), paths);
  assert.deepEqual(Object.keys(spec.paths).sort(),paths);
  assert.equal(new Set(Object.values(spec.paths).map(p=>p.get.operationId)).size,paths.length);
  const files = {};
  for (const path of paths) {
    assert(dataPage.includes(path) && llms.includes(path),path);
    files[path] = await (await get(path)).json();
  }
  const data = files["/data.json"], web = files["/web-sources.json"];
  const protocols = await call("list_protocols");
  assert.deepEqual(protocols.protocols.map(p=>p.slug).sort(), ["erc-8004","masumi","olas","tempo-mpp","virtuals-acp","x402"]);
  for (const p of protocols.protocols) {
    const result = await call("get_protocol",{slug:p.slug});
    const [field,metric] = result.measurement.field.split(".");
    const feed = files[new URL(result.measurement.source).pathname];
    assert.equal(p.metric, feed[field][metric]);
    if (p.slug === "masumi") {
      const row = result.measurement.latestCompleteObservation;
      assert(Date.parse(row.date)+7*86400000 <= Date.parse(web.masumi.asOf));
      assert.equal(row.value, web.masumi.weekly.find(w=>w.week===row.date).txs);
    }
    assert.deepEqual(p.measurement,result.measurement);
  }
  const fresh = await call("get_data_freshness");
  const current=web.x402CatalogCheck?.reported;
  if(current){
    const lens=(await call("get_off_chain",{lens:"x402Services"})).x402Services;
    assert.deepEqual((await call("get_off_chain")).x402Services,lens);
    assert.equal(lens.totalListings,current.total);
    assert.equal(lens.asOf,current.asOf);
    assert.equal(lens.domainScan?.asOf,web.x402Services?.asOf);
    assert.equal(fresh.offChain.perLensAsOf.x402Services,current.asOf);
    assert.equal(fresh.offChain.bazaarDomainScanAsOf,web.x402Services?.asOf ?? null);
    const retained=web.x402CatalogCheck.mode==="daily-v1" && !!web.x402CatalogCheck.missingReports;
    const stale=(web.staleSections ?? []).filter(k=>k!=="x402Services");
    assert.equal(lens.status,retained?"retained":"reported");
    assert.deepEqual(fresh.offChain.staleSections,retained?[...stale,"x402Services"]:stale);
  }
  assert.equal(fresh.offChain.scanDate, web.standardsAdoption.meta.date);
  assert.equal(fresh.tempo.updatedAt,files["/tempo-data.json"].updatedAt);
  assert.equal(fresh.reports.updatedAt,files["/monthly-reports.json"].updatedAt);
  assert.deepEqual((await call("get_off_chain",{lens:"standardsAdoption"})).standardsAdoption,web.standardsAdoption);
  assert.equal((await call("get_commerce_disclosures")).records.length,files["/commerce-disclosures.json"].length);
  const coverage = await call("get_coverage");
  const acp = files["/coverage-extensions.json"].acpV2;
  for (const field of ["created","completed"]) {
    const {from,to} = coverage.acpV2.last7;
    const total = acp.daily.filter(row=>row.day>=from && row.day<=to).reduce((s,r)=>s+r[field],0);
    assert.equal(coverage.acpV2.last7[field],total);
  }
  const reports = await call("get_monthly_report");
  assert.equal(reports.month,reports.availableMonths[0]);
  for (const month of reports.availableMonths) {
    const answer = await call("get_monthly_report",{month});
    const source = files["/monthly-reports.json"].reports[month].revisions.at(-1);
    assert.equal(answer.revision,source.revision);
    assert.deepEqual(answer.omissions,source.omissions);
    assert.deepEqual(answer.metrics.map(m=>[m.id,m.value,m.unit,m.momPct]),source.metrics.map(m=>[m.id,m.value,m.unit,m.momPct]));
  }
  const {questions} = await call("get_statistic");
  assert(questions.length>0);
  const dated=[];
  for(const q of questions){
    const answer=await call("get_statistic",{slug:q.slug});
    assert.equal(answer.url,q.url);
    assert(answer.answer.length>0 && answer.sources.length>0,q.slug);
    if(answer.asOf)dated.push(q.slug);
    assert(answer.sources.every(x=>/^https?:\/\//.test(x.url)));
    if(q.slug==="how-many-services-accept-x402" && current){
      assert.equal(answer.asOf,current.asOf);
      assert.equal(answer.rows[0].value,current.total.toLocaleString("en-US"));
    }
    if(q.slug==="x402-transactions")assert(answer.answer.includes(data.x402.totalTxs.toLocaleString("en-US")));
  }
  for(const [name,args] of [
    ["get_statistic",{slug:"not-a-statistic"}],["get_monthly_report",{month:"2099-12"}],
    ["get_monthly_report",{month:"2026-13"}],["get_off_chain",{lens:"__proto__"}],
    ["get_protocol",{slug:"../../data"}],
  ]) assert.equal((await client.callTool({name,arguments:args})).isError,true);
  console.log({tools:tools.length, feeds:paths.length, protocols:protocols.protocols.length,
    questions:questions.length, dated:dated.length, reports:reports.availableMonths.length, invalidRequests:5});
} finally {
  await client.close();
}
