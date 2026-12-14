// Editorial check only. No fetching, publishing or changing editorial timestamps.
import { z } from "zod";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { renderQueue } from "./review-queue.mjs";

const text = z.string().trim().min(1);
const day = z.string().date();
const link = text.refine(s => {
  try {
    const url = new URL(s, "https://agenteconomy.to");
    return (s.startsWith("https://") || /^\/(?![\\/])/.test(s)) &&
      url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
}, "Use a public HTTPS source or a site path");
const distinct = items => new Set(items).size === items.length;
const guide = z.object({
  id: text.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: text, topic: text, dek: text, answer: text,
  reviewed: day, reviewDays: z.union([z.literal(30),z.literal(90)]),
  metric: z.enum(["agents","x402","ucp","listings"]),
  art: z.enum(["identity","loop","bag","wave","globe","layers"]),
  sections: z.array(z.tuple([text,text])).min(1),
  quiz: z.object({question:text,choices:z.array(text).min(2).refine(distinct),correct:z.number().int().nonnegative(),reason:text})
    .refine(q=>q.correct<q.choices.length,"Quiz needs a valid answer"),
  sources: z.array(z.object({name:text,url:link})).min(1)
    .refine(items=>distinct(items.map(s=>s.url)),"Duplicate source")
}).strict();
const record = z.object({
  id:text, date:day, company:text, title:text, type:text, value:z.string(), label:text,
  period:text, fact:text, limit:text, url:link.refine(s=>s.startsWith('https://'))
});
const idsUnique = items=>distinct(items.map(r=>r.id));
const archive = z.array(record.extend({
  group:z.enum(["reach","ready","usage","action"]), observed:text
})).length(7).refine(idsUnique);
const expected={shop:"reach",adobe:"reach",visa:"ready",bill:"action",ali:"usage",mc:"action",first:"action"};
const shift=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10);

export function review({guides,study,feed,asOf}){
  day.parse(asOf);
  const articles=z.array(guide).min(1).refine(idsUnique,"Duplicate guide path")
    .refine(items=>distinct(items.map(g=>g.title.toLowerCase())),"Duplicate title").parse(guides);
  const rows=articles.map(g=>{
    if(g.reviewed>asOf)throw Error(g.id+" has a future review date");
    const due=shift(g.reviewed,g.reviewDays);
    return {...g,due,status:due<=asOf?"due":due<=shift(asOf,7)?"soon":"current"};
  }).sort((a,b)=>a.due.localeCompare(b.due)||a.id.localeCompare(b.id));
  const saved=archive.parse(study);
  if(saved.some(r=>expected[r.id]!==r.group||r.date>"2026-12-14")||
    !distinct(saved.map(r=>r.url))||new Set(saved.map(r=>r.company)).size!==5)
    throw Error("Review the seven-item study and its written conclusions together.");
  const flags=[];
  if(feed!==undefined){
    const current=z.array(record).refine(idsUnique).parse(feed);
    for(const original of saved){
      const other=current.find(r=>r.id===original.id);
      if(!other)flags.push({id:original.id,kind:"missing",fields:[]});
      else {
        const fields=Object.keys(record.shape).filter(k=>original[k]!==other[k]);
        if(fields.length)flags.push({id:original.id,kind:"changed",fields});
      }
    }
    for(const row of current)if(!saved.some(o=>o.id===row.id))
      flags.push({id:row.id,kind:"new",fields:[]});
  }
  return {asOf,rows,flags,checked:feed!==undefined,study:saved};
}

const read=file=>JSON.parse(readFileSync(file,"utf8"));
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const {values:args}=parseArgs({options:{"as-of":{type:"string"},feed:{type:"string"},html:{type:"string"}}});
  const data=review({
    guides:read(new URL("../content/learn.json",import.meta.url)),
    study:read(new URL("../content/checkout-2026-12.json",import.meta.url)),
    asOf:args["as-of"]??new Date().toISOString().slice(0,10),
    feed:args.feed?read(args.feed):undefined
  });
  for(const g of data.rows)console.log(g.status,g.due,g.id);
  console.log(data.checked?data.flags.length+" disclosure changes":"No disclosure file supplied. Source comparison skipped.");
  for(const f of data.flags)console.log(f.kind,f.id,f.fields.join(", "));
  if(args.html)writeFileSync(args.html,renderQueue(data));
}
