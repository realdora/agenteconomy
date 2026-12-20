import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { counted,withCounts,productionSink,setupChannel } from "../lib/assistant-usage.ts";
import { registryProof,googleProof,openAIProof } from "../lib/verification.ts";
const url=new URL("https://agenteconomy.to/api/mcp?via=claude");
const fake="t".repeat(34);
const settings={AE_MCP_COUNTS_KEY:fake,AE_MCP_COUNTS_ENABLED:"1",VERCEL_ENV:"production"};

test("no analytics on previews, local, disabled, missing secret or other hosts",()=>{
  for (const env of [{...settings,VERCEL_ENV:"preview"},{...settings,AE_MCP_COUNTS_ENABLED:undefined},{...settings,AE_MCP_COUNTS_KEY:""}])
    assert.equal(productionSink(url,env),undefined);
  for (const origin of ["http://localhost:5197","https://agenteconomy.to.example","https://preview.vercel.app"])
    assert.equal(productionSink(new URL(origin+"/api/mcp"),settings),undefined);
  for(const qs of ["","?via=example","?via=claude&via=google","?via=__proto__"])
    assert.equal(setupChannel(new URL(url.origin+"/api/mcp"+qs)),"unknown");
});
test("request scope survives interleaved calls and errors without passing arguments or answers",async()=>{
 const events=[];
 const run=(key,fn)=>withCounts(new URL(url.origin+"/api/mcp?via="+key),v=>events.push(v),fn);
 const result=await Promise.all([
   run("chatgpt",()=>counted("get_protocol",async()=>{await new Promise(r=>setTimeout(r,15));return {answer:"private-test"}})),
   run("gemini",()=>counted("get_monthly_report",async()=>({isError:true,message:"private-test"}))),
   run("claude",async()=>{await assert.rejects(counted("get_coverage",async()=>{throw Error("private-test")}))}),
   run("claude",async()=>({tools:[]})),
   counted("get_statistic",async()=>true)
 ]);
 assert.equal(result[0].answer,"private-test");
 assert.equal(events.length,3);
 assert.deepEqual(events.sort((a,b)=>a.channel.localeCompare(b.channel)),[
   {channel:"chatgpt",tool:"get_protocol",outcome:"ok"},
   {channel:"claude",tool:"get_coverage",outcome:"error"},
   {channel:"gemini",tool:"get_monthly_report",outcome:"error"},
 ]);
 const value=await withCounts(url,()=>{throw Error("down")},()=>counted("get_protocol",async()=>42));
 assert.equal(value,42);
});
test("one background write per tool, no raw content or user headers",async()=>{
 const writes=[];
 const sink=productionSink(url,settings,async(path,args)=>{writes.push({path,args});return new Response(null,{status:204})});
 await sink({channel:"claude",tool:"get_coverage",outcome:"ok"});
 assert.equal(writes.length,1);
 assert.equal(new URL(writes[0].path).pathname,"/v1/count/claude/get_coverage/ok");
 assert.deepEqual(writes[0].args.headers,{Authorization:"Bearer "+fake});
 assert.equal(writes[0].args.body,undefined);
 assert.equal(writes[0].args.redirect,"error");
});
test("every registered tool uses its own fixed counter label",async()=>{
 const src=await readFile(new URL("../app/api/[transport]/route.ts",import.meta.url),"utf8");
 const names=re=>Array.from(src.matchAll(re),m=>m[1]);
 const tools=names(/server\.registerTool\(\s*"(\w+)"/g);
 assert.equal(tools.length,9);assert.deepEqual(tools,names(/counted\("(\w+)"/g));
});
test("domain challenges default to unavailable, expose only public fields and never cache",async()=>{
 for(const bad of ["",undefined,"not json",'{"verification_tokens":[false]}'])assert.equal(googleProof(bad).status,404);
 for(const bad of ["",undefined,"-----BEGIN PRIVATE KEY-----", "invalid"])assert.equal(registryProof(bad).status,404);
 const res=googleProof(JSON.stringify({verification_tokens:["sample-one","sample-two"],internal:"never public"}));
 assert.equal(res.headers.get("cache-control"),"no-store");
 assert.deepEqual(await res.json(),{verification_tokens:["sample-one","sample-two"]});
 const example=Buffer.alloc(32,7).toString("base64");
 assert.equal(await registryProof(example).text(),"v=MCPv1; k=ed25519; p="+example+"\n");
});

test("OpenAI challenge is one plain-text value or unavailable",async()=>{
 const sample="A_Z-01234".repeat(5);
 for(const invalid of [undefined,"",sample+"\n"," "+sample,JSON.stringify(sample),sample+","+sample,"a".repeat(129)]){
   const response=openAIProof(invalid);
   assert.equal(response.status,404);
   assert.equal(await response.text(),"");
   assert.equal(response.headers.get("cache-control"),"no-store");
 }
 const proof=openAIProof(sample);
 assert.equal(proof.status,200);
 assert.equal(proof.headers.get("content-type"),"text/plain; charset=utf-8");
 assert.equal(proof.headers.get("x-robots-tag"),"noindex");
 assert.equal(proof.headers.get("cache-control"),"no-store");
 assert.equal(await proof.text(),sample);
});

test("OpenAI package includes a support page and eight distinct review cases for the registered tools",async()=>{
 const plugin=JSON.parse(await readFile(new URL("../distribution/openai/plugin.json",import.meta.url),"utf8"));
 const {interface:listing,review}=plugin.extensions["com.openai"];
 assert(listing.shortDescription.trim().length>0 && listing.shortDescription.length<=30);
 assert.equal(listing.supportURL,"https://agenteconomy.to/data/support");
 const page=await readFile(new URL("../app/data/support/page.tsx",import.meta.url),"utf8");
 assert(page.includes("mailto:"+plugin.author.email));
 const {positive,negative}=review.test_cases;
 assert.equal(positive.length,5);
 assert.equal(negative.length,3);
 const src=await readFile(new URL("../app/api/[transport]/route.ts",import.meta.url),"utf8");
 const names=new Set(Array.from(src.matchAll(/server\.registerTool\(\s*"(\w+)"/g),m=>m[1]));
 assert(positive.every(c=>names.has(c.tools_triggered)&&c.expected_behavior.trim()));
 assert(negative.every(c=>!c.tools_triggered));
 const cases=[...positive,...negative];
 assert(cases.every(c=>c.description.trim()&&c.prompt.trim()));
 assert.equal(new Set(cases.map(c=>c.prompt)).size,8);
});
