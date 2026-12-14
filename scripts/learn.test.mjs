import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { review } from "./review-learn.mjs";
import { renderQueue } from "./review-queue.mjs";

const read=file=>JSON.parse(readFileSync(new URL("../"+file,import.meta.url),"utf8"));
const guides=read("content/learn.json"), study=read("content/checkout-2026-12.json");
const base={guides,study,asOf:guides.map(g=>g.reviewed).sort().at(-1)};
test("editorial review detects bad sources, broken answers, duplicates and incorrect study classifications",()=>{
  for(const change of [
    {reviewed:"2026-02-31"},{metric:"gmv"},{sources:[]},{sources:[{url:"//example.org",name:"bad"}]},
    {quiz:{...guides[0].quiz,correct:99}}
  ])assert.throws(()=>review({...base,guides:[{...guides[0],...change}]}));
  assert.throws(()=>review({...base,guides:[...guides,guides[0]]}));
  assert.throws(()=>review({...base,study:study.map(r=>({...r,group:"action"}))}));
});
test("due dates follow editorial checks, with a seven day warning",()=>{
  const guides=[{...base.guides[0],reviewed:"2026-12-14",reviewDays:30},
    {...base.guides[1],reviewed:"2026-12-14",reviewDays:90}];
  const check=asOf=>review({...base,guides,asOf}).rows.map(g=>g.status);
  assert.deepEqual(check("2027-01-05"),["current","current"]);
  assert.deepEqual(check("2027-01-06"),["soon","current"]);
  assert.deepEqual(check("2027-01-13"),["due","current"]);
  assert.deepEqual(check("2027-03-14"),["due","due"]);
});
test("new, removed and corrected disclosures raise flags without changing the saved study",()=>{
  const before=JSON.stringify(study), feed=structuredClone(study);
  assert.equal(review({...base,feed}).flags.length,0);
  feed.shift();
  feed[0].fact+=" Updated.";
  feed.push({...feed[1],id:"new-article"});
  const data=review({...base,feed});
  assert.deepEqual(data.flags.map(f=>f.kind),["missing","changed","new"]);
  assert.deepEqual(data.flags[1].fields,["fact"]);
  assert.equal(JSON.stringify(study),before);
  assert.equal(review(base).checked,false);
  assert.ok(renderQueue(data).includes("3 项变动"));
});
test("the historical listing example remains reproducible as the feed changes",()=>{
  const r=read("public/learn/bazaar-2026-12-14.json");
  assert.equal(r.returnedListings-r.duplicateListings,r.totalListings);
  const lesson=guides.find(g=>g.id==="service-listings");
  for(const v of [r.returnedListings,r.totalListings])
    assert.ok(lesson.sections.flat().join(" ").includes(v.toLocaleString("en-US")));
});
