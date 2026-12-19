import test from "node:test";
import assert from "node:assert/strict";
import {receive,toolNames} from "./worker.mjs";
import {example,collectUsage,render,query} from "./report.mjs";
import {period} from "../distribution/report.mjs";
const range=period(28,"2026-12-18");
const key="a".repeat(36);
test("only fixed channels, tools, results and an authenticated empty POST reach the counter",async()=>{
 const points=[], env={AE_MCP_COUNTS_KEY:key,COUNTS:{writeDataPoint:p=>points.push(p)}};
 const r=(path,token=key,body=null)=>receive(new Request("https://example.test/v1/count/"+path,{method:"POST",headers:{authorization:"Bearer "+token},body}),env);
 const ok="chatgpt/get_protocol/ok";
 assert.equal((await r(ok,"x")).status,403);
 assert.equal((await r(ok,"b".repeat(36))).status,403);
 assert.equal((await r(ok,key,"private")).status,400);
 for(const bad of [ok+"?via=other","user/get_protocol/ok","chatgpt/unknown/ok","gemini/get_coverage/other"])
   assert.equal((await r(bad)).status,404);
 for(const name of toolNames)assert.equal((await r("gemini/"+name+"/ok")).status,204);
 assert.equal(points.length,9);
 assert.deepEqual(points[0],{indexes:["gemini"],blobs:["gemini","list_feeds","ok"],doubles:[1]});
});
test("edge POSTs can have an empty stream, but no payload may reach analytics", async()=>{
 const points=[], env={AE_MCP_COUNTS_KEY:key,COUNTS:{writeDataPoint:p=>points.push(p)}};
 const req=body=>new Request("https://example.test/v1/count/claude/get_coverage/ok",{
   method:"POST",headers:{authorization:"Bearer "+key},body,duplex:"half"
 });
 const empty=req(new Uint8Array(0));
 assert.notEqual(empty.body,null);
 assert.equal((await receive(empty,env)).status,204);
 const mixed=req(new ReadableStream({start(c){c.enqueue(new Uint8Array(0));c.enqueue(new Uint8Array([1]));c.close()}}));
 assert.equal((await receive(mixed,env)).status,400);
 assert.equal(points.length,1);
});
test("analytics share a calendar day and tolerate source outages",async()=>{
 assert.match(query(range),/SUM\(_sample_interval\)/);
 assert.throws(()=>query({...range,from:"bad"}));
 const cloud=async()=>({data:[{channel:"claude",tool:"get_statistic",outcome:"ok",calls:"16",sampling:"2",day_id:String((range.from+28800)/86400)}]});
 const ga=async(_,params)=>{
   assert.equal(params.dimensionFilter.andGroup.expressions[2].filter.stringFilter.value,"copy_url");
   return {metadata:{timeZone:"Asia/Shanghai"},rows:[{dimensionValues:[{value:"20261218"},{value:"claude"}],metricValues:[{value:"12"}]}]};
 };
 const r=await collectUsage(range,{ga,cloud});
 assert.deepEqual(r.calls,[[0,"claude","get_statistic","ok",16]]);
 assert.deepEqual(r.copies,[[27,"claude",12]]);
 assert(r.sampled);assert.equal(r.dates.at(-1),range.endDate);
 assert.equal((await collectUsage(range,{})).calls,null);
 assert.equal((await collectUsage(range,{ga:async()=>({metadata:{subjectToThresholding:true}})})).copies,null);
 assert.equal((await collectUsage(range,{cloud:async()=>({data:[{channel:"arbitrary"}]})})).calls,null);
});
test("sample and missing data remain distinguishable and private",async()=>{
 const sample=example(range);
 assert(sample.demo && sample.calls.every(r=>r[4]>0));
 const real=await collectUsage(range,{});
 assert(!real.demo && real.copies===null);
 const html=await render(real);
 assert(!html.includes("__COUNTS__") && !html.includes("https://"));
});
