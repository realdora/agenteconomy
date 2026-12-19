// Private offline HTML. No credentials in the output, no remote scripts.
// node report.mjs --demo [YYYY-MM-DD]  or  node report.mjs --live [YYYY-MM-DD]
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { period,readClients } from "../distribution/report.mjs";
import { channels,toolNames } from "./worker.mjs";

const day=86400, offset=8*3600;
const dateKey=sec=>new Date((sec+offset)*1000).toISOString().slice(0,10);
const validate=n=>{const v=Number(n);if(n==null || n==="" || !Number.isSafeInteger(v)||v<0) throw Error("Invalid count");return v;};
export function query({from,to}){
  if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||to-from!==28*day)throw Error("Expected four weeks");
  return "SELECT intDiv(toUnixTimestamp(timestamp) + 28800, 86400) AS day_id, "+
    "blob1 AS channel, blob2 AS tool, blob3 AS outcome, SUM(_sample_interval) AS calls, MAX(_sample_interval) AS sampling "+
    "FROM ae_mcp_calls WHERE toUnixTimestamp(timestamp) >= "+from+" AND toUnixTimestamp(timestamp) < "+to+
    " GROUP BY day_id, blob1, blob2, blob3 LIMIT 2017 FORMAT JSON";
}
const empty=(range,demo=false)=>({
  demo, sampled:false, calls:null, copies:null, tools:toolNames,
  dates:Array.from({length:28},(_,i)=>dateKey(range.from+i*day)),
});
export async function collectUsage(range,{ga,cloud}) {
  const result=empty(range);
  if(cloud)try {
    const {data}=await cloud(query(range));
    if(!Array.isArray(data)||data.length>2016)throw Error("Unusable Cloudflare response");
    result.calls=data.map(r=>{
      const date=result.dates.indexOf(dateKey(validate(r.day_id)*day-offset));
      if(date<0||!channels.includes(r.channel)||!toolNames.includes(r.tool)||!["ok","error"].includes(r.outcome))throw Error("Unknown dimension");
      if(validate(r.sampling)>1)result.sampled=true;
      return [date,r.channel,r.tool,r.outcome,validate(r.calls)];
    });
  }catch{result.calls=null}
  if(ga)try {
    const res=await ga(":runReport",{
      dateRanges:[{startDate:range.startDate,endDate:range.endDate}],
      dimensions:[{name:"date"},{name:"customEvent:ae_channel"}],metrics:[{name:"eventCount"}],
      dimensionFilter:{andGroup:{expressions:[["hostName","agenteconomy.to"],["eventName","ai_connect"],["customEvent:action","copy_url"]]
        .map(([fieldName,value])=>({filter:{fieldName,stringFilter:{matchType:"EXACT",value}}}))}},limit:300,
    });
    if(res.metadata?.timeZone!=="Asia/Shanghai"||res.metadata.subjectToThresholding||res.metadata.dataLossFromOtherRow||
      res.metadata.samplingMetadatas?.length||res.rowCount>300)throw Error("GA data incomplete");
    result.copies=(res.rows??[]).map(r=>{
      const [d,c]=r.dimensionValues.map(i=>i.value);
      const idx=result.dates.findIndex(x=>x.replaceAll("-","")===d);
      if(idx<0||!channels.slice(0,3).includes(c))throw Error("Unexpected setup source");
      return [idx,c,validate(r.metricValues[0].value)];
    });
  }catch{result.copies=null}
  return result;
}
export function example(range) {
  const d=empty(range,true);
  d.calls=[];d.copies=[];
  for(let i=0;i<28;i++) channels.forEach((c,j)=>{
    const total=Math.round((22+i*1.1+((i*11+j*5)%21)) * [1,.68,.34,.19][j]);
    let used=0;
    [0.04,.34,.17,.13,.06,.10,.08,.05,.03].forEach((share,k)=>{
      const n=k===8?total-used:Math.floor(total*share);
      used+=n;
      const err=n>1 && (i+j*3+k*7)%10===0?1:0;
      if(n>err)d.calls.push([i,c,toolNames[k],"ok",n-err]);
      if(err)d.calls.push([i,c,toolNames[k],"error",err]);
    });
    if(j<3)d.copies.push([i,c,Math.round((total+i%5)/7)]);
  });
  return d;
}
export async function render(model){
  const read=(name)=>readFile(new URL(name,import.meta.url));
  let html=(await read("usage.html")).toString();
  for(const [key,file] of [["UI","Geist_Variable-s.p.0-te~ja_gpvcf.woff2"],["MONO","GeistMono_Variable.p.17jn9btb_52pq.woff2"]]){
    html=html.replace("__FONT_"+key+"__",(await read("../../dashboard/fonts/"+file)).toString("base64"));
  }
  return html.replace("__COUNTS__",JSON.stringify(model).replaceAll("<","\\u003c"));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [mode,end]=process.argv.slice(2);
  if(!["--demo","--live"].includes(mode))throw Error("Choose --demo or --live");
  const range=period(28,end);
  const model=mode==="--demo"?example(range):await collectUsage(range,readClients());
  process.stdout.write(await render(model));
  if(!model.demo&&(!model.copies||!model.calls))process.exitCode=1;
}
