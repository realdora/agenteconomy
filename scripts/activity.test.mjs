import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const loaded = new Map();
// Transpile the same modules used by Next. Synthetic fixtures only, no network.
function load(file) {
  if (file.startsWith('@/content/')) return load('../content/' + file.split('/').pop());
  if (!file.startsWith('.')) return require(file);
  if (loaded.has(file)) return loaded.get(file);
  const json = file.endsWith('.json');
  const source = fs.readFileSync(new URL('../lib/' + file + (json ? '' : '.ts'), import.meta.url), 'utf8');
  if (json) return JSON.parse(source);
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } });
  const result = {};
  loaded.set(file, result);
  new Function('exports', 'require', outputText)(result, load);
  return result;
}
const { activityIndex, facilitatorShares, tokenShareLabel } = load('./activity');
const { completedActivity, tempoPeriods } = load('./activity-feed');
const { x402Concentration } = load('./concentration');
const { completeWeeks } = load('./complete-days');
const { getStatDoc } = load('./stats-registry');

const main = {
  x402: {totalTxs:213962861, totalVolume:44418510},
  olas: {totalTxs:19935236},
  virtualsAcp: {totalMemos:12363739},
  baseAgentic: {totalTxs:3073289},
  erc8004Registry: {totalAgents:2389659},
  tempoMpp: {totalEvents:48679},
};
const web = {masumi:{totalTxs:40613}};
test('all seven series appear once in both answers, including Masumi',()=>{
  const index = activityIndex(main,web);
  assert.equal(index.total,251814076);
  assert.equal(index.parts.length,7);
  for (const slug of ['how-big-is-the-agent-economy','what-is-the-agent-economy']) {
    const build = getStatDoc(slug).build;
    const result = build({data:main, web, index});
    assert.match(result.answer,/251,814,076/);
    assert.equal(result.rows.filter(r=>r.label.includes('Masumi') && r.value==='40,613').length,1);
    assert.equal(build({data:main, web, index:null}),null);
  }
});
test('unavailable, zero and invalid values are distinct',()=>{
  assert.equal(activityIndex(main,null),null);
  assert.equal(activityIndex({...main,olas:undefined},web),null);
  for(const n of [null,-1,NaN,'40613',1.5,Number.MAX_SAFE_INTEGER]) assert.equal(activityIndex(main,{masumi:{totalTxs:n}}),null);
  assert.equal(activityIndex(main,{masumi:{totalTxs:0}}).total,251773463);
});
test('aggregates are never ranked, never dropped from the distribution',()=>{
  const protocols = [{name:'Other',share:27.9},{name:'PayAI',share:24.1},{name:'Coinbase',share:26.6}];
  const result=getStatDoc('x402-facilitators').build({data:{x402:{protocols,facilitatorsTracked:18}}});
  assert.match(result.answer,/Coinbase leads named facilitators with 26.6%/);
  assert.match(result.answer,/approximately 50.7%/);
  assert(!result.answer.includes('54.5%'));
  assert(result.chart.points.some(p=>p.label==='Other' && p.value===27.9));
  assert.equal(facilitatorShares([{name:' OTHER ',share:99}]).first,undefined);
  assert.equal(facilitatorShares([protocols[1]]).topTwo,null);
  assert.equal(protocols[0].name,'Other');
});
test('recent concentration includes Other only in denominator',()=>{
  const recentFacilitators=['01','02','03'].flatMap(day=>[{project:'Other',txs:9},{project:'A',txs:1}].map(r=>({...r,day:'2026-03-'+day})));
  const c=x402Concentration({x402:{recentFacilitators}});
  assert.equal(c.largest,'A'); assert.equal(c.total,30); assert.equal(c.share,0.1); assert.equal(c.sources,1);
});
test('weekly cutoff uses the observation date even after midnight or a delayed refresh',()=>{
  const rows=[{week:'2026-12-07',txs:291},{week:'2026-11-30',txs:36752}];
  const future=new Date('2027-01-01');
  assert.deepEqual(completeWeeks(rows,'2026-12-07T00:00:00Z',future),[rows[1]]);
  assert.deepEqual(completeWeeks(rows,'2026-12-13T23:59:59Z',future),[rows[1]]);
  assert.equal(completeWeeks(rows,'2026-12-14T00:00:00Z',future).at(-1).txs,291);
  assert.deepEqual(completeWeeks(rows,null,future),[]);
  assert.deepEqual(completeWeeks(rows,'2026-12-14T00:00:00Z',new Date('2026-12-10')), [rows[1]]);
});
test('query timestamps win, raw snapshots are preserved, complete zero survives',()=>{
  const snapshot={updatedAt:'2026-12-15',meta:{queries:{erc8004Registry:{executedAt:'2026-12-12T12:53:00Z'}}},
    erc8004Registry:{asOf:'2026-12-13',daily:[{day:'2026-12-12',agents:1141},{day:'2026-12-11',agents:1248}]},
    x402:{asOf:'2026-12-12',daily:[{day:'2026-12-10',txs:null},{day:'2026-12-11',txs:0},{day:'2026-12-12',txs:6}]},
    olas:{weekly:[{week:'2026-12-07',txs:291}]}};
  const safe=completedActivity(snapshot,null,new Date('2027-01-01'));
  assert.equal(safe.erc8004Registry.daily.at(-1).agents,1248);
  assert.deepEqual(safe.x402.daily,[{day:"2026-12-11",txs:0}]);
  assert.deepEqual(safe.olas.weekly,[]);
  assert.equal(snapshot.erc8004Registry.daily.length,2);
});
test('Tempo legacy or partial coverage cannot certify zero days across both contracts',()=>{
  const data={daily:[{day:'2026-12-09',events:26}],totalEvents:26};
  const feed={...data,updatedAt:'2026-12-15T05:00:00Z'};
  const now=new Date('2027-01-01');
  assert.deepEqual(tempoPeriods(data,feed,now).daily,[]);
  assert.deepEqual(tempoPeriods(data,{...feed,totalEvents:27},now).daily,[]);
  assert.deepEqual(tempoPeriods(data,null,now).daily,[]);
});
test('no rounded boundary implies exact 0 or 100 without both inputs',()=>{
  for (const [usdcSharePct,expected] of [[100,'≈100%'],[0,'≈0%'],[99.999,'>99.99%'],[0.001,'<0.01%'],[98.6751,'98.68%'],[-1,null],[101,null],[NaN,null]]) {
    assert.equal(tokenShareLabel({usdcSharePct}),expected);
  }
  assert.equal(tokenShareLabel({usdcSharePct:100,totalVol:1}),'≈100%');
  assert.equal(tokenShareLabel({usdcSharePct:100,usdcVol:1,totalVol:1}),'100%');
  const answer=getStatDoc('usdc-share-of-agent-payments').build({data:{x402:{tokenSplit:{usdcSharePct:100,windowDays:30}}}});
  assert.match(answer.answer,/≈100%.*Base.*30 days/);
  assert.equal(answer.rows[0].value,'≈100%');
  assert.equal(answer.chart.points[0].display,'≈100%');
});

test('card hosts are a separate scan, with a reconciled week and a dated discrepancy note',()=>{
  const {summarizeCoverage}=load('./coverage-feed');
  const daily=Array.from({length:7},(_,i)=>({day:'2026-03-0'+(i+1),total:6,exLargestSource:3,topSources:[{source:'example.org',registered:3}]}));
  const history={from:daily[0].day,through:daily[5].day,comparedDays:6,matchedDays:5,missing:[],mismatches:[{day:daily[2].day,sources:6,published:4,reviewed:true}]};
  const section={asOf:daily[6].day,daily,reconcile:{mismatches:[],history},last7:{from:daily[0].day,to:daily[6].day,total:42,largestSource:'example.org',largestRegistered:21,exLargest:21}};
  const input={erc8004Sources:section,runs:{erc8004Sources:{ok:true}},acpV2:{daily:[{day:daily[1].day,created:9}],asOf:daily[1].day}};
  const c=summarizeCoverage(input);
  assert.match(c.erc.historyNote,/1 of 6 complete days/);
  const registry={asOf:'2026-03-07T10:00:00Z',daily:daily.map(d=>({day:d.day,agents:6})),chains:[]};
  const doc=getStatDoc('erc-8004-agents').build({coverage:c,data:{erc8004Registry:registry}});
  assert.equal(doc.chart.points.length,6);
  assert.ok(doc.rows.some(row=>row.note?.includes('1 of 6')));
  for(const mutate of [s=>s.daily.splice(1,1),s=>s.last7.total++,s=>s.daily[1].total=null,s=>s.daily[2].day=s.daily[1].day,
    s=>s.reconcile.history.mismatches[0].reviewed=false,s=>s.reconcile.history.missing.push({day:daily[2].day}),s=>s.reconcile.mismatches.push({})]){
    const copy=structuredClone(input);
    mutate(copy.erc8004Sources);
    const checked=summarizeCoverage(copy);
    assert.equal(checked.erc,null);
    assert.equal(checked.acp.total,9);
  }
  input.runs.erc8004Sources.ok=false;
  assert.equal(summarizeCoverage(input).erc,null);
});
test('Bazaar uses the official count and dates the separate, older domain scan',()=>{
  const {bazaarLens,lensStaleness}=load('./bazaar');
  const doc=getStatDoc('how-many-services-accept-x402');
  const yesterday='2026-12-28T19:21:30.803Z', today='2026-12-29T01:34:57.496Z';
  const web={x402Services:{uniqueProviders:3715,totalListings:61296,reportedTotal:61297,asOf:yesterday,top2ListingSharePct:9}};
  assert.equal(doc.build({web}).rows[0].value,'61,297');
  web.staleSections=['x402Services','virtuals'];
  web.x402CatalogCheck={checkedAt:today,failedScans:1,reported:{total:62730,asOf:today}};
  const page=doc.build({web});
  assert.equal(page.asOf,today);
  assert.equal(page.rows[0].value,'62,730');
  assert.match(page.rows[1].note,/December 28/);
  assert.doesNotMatch(JSON.stringify(page),/61,29[67]/);
  assert.equal(bazaarLens(web).totalListings,62730);
  assert.equal(bazaarLens(web).domainScan.asOf,yesterday);
  assert.deepEqual(lensStaleness(web),['virtuals']);
  for(const reported of [undefined,null,{total:'62730',asOf:today},{total:0,asOf:today},
      {total:61700,asOf:'2026-12-30'},{total:61700,asOf:'2026-12-27'}]){
    web.x402CatalogCheck.reported=reported;
    assert.equal(doc.build({web}),null);
    assert.equal(bazaarLens(web).totalListings,null);
    assert.ok(lensStaleness(web).includes('x402Services'));
  }
  web.x402CatalogCheck.reported={total:62200,asOf:today};
  delete web.x402Services;
  assert.equal(doc.build({web}).rows.length,1);
  assert.equal(bazaarLens(web).domainScan,null);
});

test('the definition describes the whole sector independently of the on-chain example', () => {
  const guide = getStatDoc('what-is-the-agent-economy');
  assert.match(guide.definition, /work, services and payments/);
  assert.match(guide.sources.map(r=>r.url).join(' '), /\/agentic-commerce/);
  assert.match(guide.build({data: main, index: activityIndex(main,web)}).answer, /only public blockchain activity/);
});

test('commerce scans retain the observation date, real zeros and missing checks', () => {
  const {commerceScan} = load('./commerce');
  const source = { asOf: '2026-12-13', meta: {date: '2026-12-07'},
    rows: [{check:'ucp',value:5}, {check:'x402',value:0}] };
  assert.deepEqual(commerceScan(source), {date:'2026-12-07', checks:[{name:'UCP',value:5},{name:'x402',value:0}]});
  for (const bad of [null, {}, {...source,meta:{date:'2026-02-31'}}, {...source,rows:[]},
    {...source,rows:[...source.rows,source.rows[0]]}, {...source,rows:[{check:'acp',value:-1}]}]) {
    assert.equal(commerceScan(bad),null);
  }
});

test('company reports preserve qualifiers and reject unsafe links, duplicates and missing limits', async () => {
  const {getDisclosures} = load('./commerce');
  const row = {id:'demo',company:'Test',date:'2026-04-04',period:'March 2026',
    type:'Pilot',value:'',label:'Trial',title:'Pilot',fact:'Trial launched',
    limit:'Count undisclosed',url:'https://example.org/report'};
  const feeds = load('./feed-fetch'), original = feeds.fetchFeed;
  try {
    feeds.fetchFeed = async () => Response.json([row]);
    assert.deepEqual(await getDisclosures(),[row]);
    for (const body of [[],[row,row],[{...row,url:'javascript:alert(1)'}],[{...row,limit:''}]]) {
      feeds.fetchFeed = async () => Response.json(body);
      assert.equal(await getDisclosures(), null);
    }
    feeds.fetchFeed = async () => { throw Error('unavailable'); };
    assert.equal(await getDisclosures(), null);
  } finally { feeds.fetchFeed = original; }
});

test('official directory counts require a complete scan and keep Smithery historical',()=>{
  const doc = getStatDoc('how-many-mcp-servers-are-there');
  const supply = {officialMcpServers:4000, asOf:'2026-12-16', walk:{exhausted:true,count:4000,pages:40,sha256:'a'.repeat(64)},
    smitheryMcpServers:38, smitheryAsOf:'2026-11-04'};
  const build = a=>doc.build({web:{updatedAt:'2026-12-17',agentSupply:a}});
  assert.equal(build(supply).asOf,'2026-12-16');
  assert.match(build(supply).rows[1].note,/Historical · November 4, 2026/);
  assert.equal(build({...supply,walk:{...supply.walk,exhausted:false}}),null);
  assert.equal(build({...supply,officialMcpServers:4100}),null);
  assert.equal(build({...supply,walk:{...supply.walk,pages:39}}),null);
  assert.equal(build({...supply,walk:{...supply.walk,sha256:undefined}}),null);
  assert.equal(build({...supply,smitheryMcpServers:undefined}).rows.length,1);
});

test('Virtuals measurements show separate dates and undated counts never enter the census',()=>{
  const data = {...main,updatedAt:'2026-12-17'};
  const web = {virtuals:{launchedAgents:100, launchedAsOf:'2026-12-16', acpRegisteredAgents:60,
    acpAsOf:'2026-12-14', staleParts:['registrations','aggregates'],
    aggregates:{asOf:'2026-12-11',totalJobs:31,grossAgenticUsd:200}}};
  const doc = getStatDoc('how-many-ai-agents-are-onchain');
  const result = doc.build({data,web});
  assert.match(result.answer,/100 launches as of December 16/);
  assert.match(result.rows.find(row=>row.label.includes('ACP')).note,/Last confirmed · December 14/);
  assert.doesNotMatch(result.answer,/at least|2,389,759/);
  assert.equal(result.rows[0].value,'2,389,659');
  const money = getStatDoc('how-much-money-do-ai-agents-move').build({data,web});
  assert.match(money.answer,/31 job entries as of December 11/);
  assert.equal(money.rows[1].note,'API sum · December 11, 2026');
  const fallback = doc.build({data,web:{virtuals:{launchedAgents:100}}});
  assert.equal(fallback.rows[0].value,'2,389,659');
  assert.equal(fallback.chart.points.length,1);
});

test('x402 stats keep full counts and date the unfinished month against the saved feed', () => {
  const x402 = {
    totalTxs: 100000007, totalVolume: 42, asOf: '2026-01-08T03:00:00Z',
    monthly: [{month:'Dec 25',txs:99999999},{month:'Jan 26',txs:8}],
    daily: [{day:'2026-01-07',txs:3}], chainsTracked:2, facilitatorsTracked:1,
  };
  const build = getStatDoc('x402-transactions').build;
  const stats = build({data:{x402}});
  assert.deepEqual(stats.chart.points.map(p=>p.value), [99999999,100000007]);
  assert.deepEqual(stats.monthlyChart.points.map(p=>p.value), [99999999,8]);
  assert.deepEqual(stats.chart.points.map(p=>p.partial), [false,true]);
  assert.match(stats.extraFaq[0].a, /Jan 2026.*100,000,007/);
  assert.equal(stats.rows[2].note, 'January 7, 2026');
  const clipped = build({data:{x402:{...x402, totalTxs:100000008}}});
  assert.equal(clipped.chart, undefined);
  assert.equal(clipped.monthlyChart, undefined);
  assert.equal(clipped.rows[0].value, '100,000,008');
  assert.equal(clipped.extraFaq.length, 0);
});

test('metric metadata preserves memo totals and distinguishes unavailable job data from zero',()=>{
  const {describeMetrics}=load('./metric-scope');
  const get=acp=>describeMetrics(main,null,acp)('virtuals-acp','virtualsAcp','totalMemos');
  assert.equal(get(null).acpV2.last7,null);
  assert.equal(get(null).acpV2.status,'unavailable');
  const jobs={from:'2026-10-12',to:'2026-10-18',created:4,completed:0};
  const info=get({last7:jobs});
  assert.equal(info.field,'virtualsAcp.totalMemos');
  assert.deepEqual(info.acpV2.last7,jobs);
  assert.equal(info.acpV2.status,'observed');
  assert.equal(info.latestCompleteObservation,null);
  assert.match(describeMetrics(main,null,null)('erc-8004','erc8004Registry','totalAgents').unit,/registration events/);
});

test('the first UCP edition uses consecutive weeks and equally weighted, unrounded rates',()=>{
  const {scans,windows,changes,last}=load('./ucp-study');
  assert.equal(scans.length,24);
  for(const [i,row] of scans.entries()){
    if(i)assert.equal(Date.parse(row.date)-Date.parse(scans[i-1].date),7*86400000);
    assert.ok(row.ucp<=row.scanned && row.scanned>0);
  }
  assert.equal(windows.length,17);
  assert.equal(changes,5);
  assert.equal((last.rate-last.prior).toFixed(2),'-1.05');
  assert.equal((last.after-last.before).toFixed(2),'0.22');
});

test('the UCP scan appendix compares weekly means across three disjoint blocks',()=>{
  const {scans,blocks,opening,middle,closing,coverage,loss,recovery,adjusted,aboveClose,study,regainedShare}=load('./ucp-study');
  assert.deepEqual(blocks.flatMap(b=>b.rows),scans);
  assert.deepEqual(blocks.map(b=>b.rows.length),[8,8,8]);
  assert.ok(scans.every(row=>row.attempted>=row.scanned));
  assert.deepEqual(blocks.map(b=>b.ucp),[7377,4883.75,5866.75]);
  assert.deepEqual(blocks.map(b=>b.scanned),[108480.625,108546,115929.125]);
  assert.deepEqual(blocks.map(b=>b.rate.toFixed(2)),['6.78','4.50','5.06']);
  assert.ok(Math.max(...opening.rows.map(r=>r.scanned))<Math.min(...closing.rows.map(r=>r.scanned)));
  assert.equal(aboveClose,6);
  assert.equal(coverage.toFixed(1),'6.9');
  assert.equal(loss.toFixed(1),'20.5');
  assert.equal(recovery.toFixed(1),'20.1');
  assert.equal(Math.round(regainedShare),39);
  assert.equal(Math.round(adjusted.ucp),5277);
  assert.equal((100*(closing.ucp/adjusted.ucp-1)).toFixed(1),'11.2');
  assert.match(study.finding,/Universal Commerce Protocol \(UCP\).*Google/);
  assert.match(study.definition,/Universal Commerce Protocol \(UCP\).*AI assistants.*online stores/);
});

test('a cart transfer reports no purchase outcome, including on a paid order',()=>{
  const {cartOutcome,subtotal}=load('./ucp-cart');
  assert.equal(subtotal,50);
  assert.deepEqual(cartOutcome(false,true),{storeOrders:1,googlePurchases:null});
  assert.deepEqual(cartOutcome(false,false),{storeOrders:0,googlePurchases:null});
  assert.deepEqual(cartOutcome(true,true),{storeOrders:1,googlePurchases:1});
  assert.deepEqual(cartOutcome(true,false),{storeOrders:0,googlePurchases:0});
});

test('long-run UCP direction holds across all matched start and end windows',()=>{
  const {sensitivity}=load('./ucp-study');
  assert.deepEqual(sensitivity.map(s=>s.weeks),[4,5,6,7,8,9,10,11,12]);
  assert.ok(sensitivity.every(s=>s.scans>0 && s.detections<0 && s.points<0));
});

test('growth keeps the last closed month even before a new partial bucket appears',()=>{
  const build=getStatDoc('is-x402-growing').build;
  const monthly=['Aug 26','Sep 26','Oct 26','Nov 26'].map((month,i)=>({month,txs:100-i,vol:45}));
  for (const rows of [monthly,[...monthly,{month:'Dec 26',txs:1,vol:1}]]) {
    const result=build({data:{x402:{monthly:rows,asOf:'2026-12-01T04:00:00Z'}}});
    assert.match(result.answer,/Nov 26 recorded 97/);
    assert.equal(result.chart.points.length,4);
  }
});

test('chain rankings keep partial listings and over-counted address activity outside headline shares',()=>{
  const rank=getStatDoc('which-chain-has-the-most-ai-agents').build;
  const data={x402:{chains:[{name:'Base',txs:107}],totalTxs:100},erc8004Registry:{totalAgents:100,chains:[{name:'Base',agents:99}]}};
  const result=rank({data});
  assert.doesNotMatch(JSON.stringify(result),/%|undefined|settlements/);
  assert.match(result.answer,/107 records/);
  data.erc8004Registry.totalAgents=99;
  assert.ok(rank({data}).rows.some(row=>row.note==='100.0% of total'));
  const vs=getStatDoc('x402-vs-virtuals-acp').build({data:main,coverage:{acp:{last7:{from:'2026-10-12',to:'2026-10-18',completed:0}}}});
  assert.match(vs.answer,/0 job completions/);
  assert.doesNotMatch(JSON.stringify(vs.rows),/Ratio/);
});

test('Tempo daily data and MCP accept only a matched dual-contract scan, excluding partial days',()=>{
  const now=new Date('2026-12-28T15:00Z');
  const stream='0x33b901018174ddabe4841042ab76ba85d4e24f25', reserve='0x4d50500000000000000000000000000000000000';
  const feed={updatedAt:'2026-12-28T11:00:00Z',totalEvents:4,uniquePayers:1,uniquePayees:1,byType:{Settled:4},
    coverage:{chain:4217,version:'stream-and-reserve-v1',firstBlock:'9764000',headBlock:'56003964',headTs:1798429980,
      logs:4,from:'2026-03-18',through:'2026-12-27',emitters:{[stream]:1,[reserve]:3}},
    daily:['2026-03-17','2026-12-25','2026-12-27','2026-12-28'].map((day,i)=>({day,events:1,reserveEvents:i?1:0,byType:{Settled:1},payers:1,payees:1}))};
  const {daily}=tempoPeriods(feed,feed,now);
  assert.equal(daily.length,285);
  assert.equal(daily[0].day,'2026-03-18');
  assert.deepEqual(daily.slice(-3).map(r=>r.events),[1,0,1]);
  const {describeMetrics}=load('./metric-scope');
  const describe=t=>describeMetrics({tempoMpp:feed},t,null,now)('tempo-mpp','tempoMpp','totalEvents');
  assert.equal(describe(feed).latestCompleteObservation.date,'2026-12-27');
  for(const change of [f=>delete f.coverage.emitters[reserve], f=>f.daily[1].reserveEvents=0,
    f=>f.daily[1].byType.Settled=8,f=>f.coverage.through='2026-12-28', f=>f.coverage.headBlock='56000000']){
    const bad=structuredClone(feed); change(bad);
    assert.deepEqual(tempoPeriods(feed,bad,now).daily,[]);
    assert.equal(describe(bad).latestCompleteObservation,null);
  }
});

test('PayAI notices follow the relevant query without changing catalog or token composition pages',()=>{
  const {payaiNote}=load('./coverage-notes');
  const scope={queries:{x402Daily:{status:'excluded'},x402Cumulative:{status:'included'}}};
  assert.match(payaiNote('x402-daily-transactions',scope),/Some transfers/);
  assert.equal(payaiNote('x402-transactions',scope),null);
  assert.equal(payaiNote('x402-vs-tempo-mpp',scope),null);
  assert.equal(payaiNote('how-many-services-accept-x402',scope),null);
  assert.equal(payaiNote('usdc-share-of-agent-payments',scope),null);
  assert.equal(payaiNote('x402-transactions'),null);
  assert.match(payaiNote('x402-transactions',{}),/under review/);
});

test('daily Bazaar declarations and scans can disagree in either order without crossing the clocks',()=>{
  const {bazaarLens,lensStaleness}=load('./bazaar')
  const doc=getStatDoc('how-many-services-accept-x402')
  const scan='2026-12-29T06:00:00Z', head='2026-12-29T05:59:45Z'
  const web={staleSections:['virtuals'],x402CatalogCheck:{mode:'daily-v1',failedScans:0,checkedAt:scan,
    reported:{total:59793,asOf:head}},
    x402Services:{asOf:scan,reportedTotal:61121,totalListings:61121,uniqueProviders:3730,top2ListingSharePct:9}}
  const c=web.x402CatalogCheck
  assert.equal(doc.build({web}).rows[0].value,'59,793')
  assert.equal(doc.build({web}).rows[1].observedAt,scan)
  assert.equal(bazaarLens(web).asOf,head)
  assert.equal(bazaarLens(web).status,'reported')
  assert.equal(bazaarLens(web).domainScan.asOf,scan)
  c.checkedAt='2026-12-29T12:00:00Z'
  c.missingReports=1
  assert.equal(doc.build({web}).rows[0].note,'Last reported by Coinbase')
  assert.equal(bazaarLens(web).status,'retained')
  assert.equal(bazaarLens(web).asOf,head)
  assert.deepEqual(lensStaleness(web),['virtuals','x402Services'])
  delete c.missingReports
  c.checkedAt='2027-01-01T06:00:00Z'
  c.reported={total:61001,asOf:c.checkedAt}
  c.failedScans=3
  web.staleSections.push('x402Services')
  assert.equal(doc.build({web}).rows[0].value,'61,001')
  assert.equal(doc.build({web}).rows[1].value,'3,730')
  assert.equal(doc.build({web}).rows.length,2)
  assert.equal(bazaarLens(web).domainScan.top2ListingSharePct,undefined)
  assert.deepEqual(lensStaleness(web),['virtuals'])
  c.failedScans=0
  web.staleSections=[]
  for(const reported of [undefined,{total:-1,asOf:head},{total:22,asOf:'2026-02-31T12:00:00Z'}]){
    c.reported=reported
    assert.equal(bazaarLens(web).status,'unavailable')
    assert.equal(doc.build({web}),null)
    assert.deepEqual(lensStaleness(web),['x402Services'])
  }
})

test('each December question leads to a known statistic',()=>{
  const questions=load('../content/stats-guide-2026-12.json');
  for(const entry of questions) assert.equal(getStatDoc(entry.slug)?.slug,entry.slug);
});

test('the x402 cumulative series and Tempo sessions distinguish requests, transaction IDs and transfers',()=>{
  const total=getStatDoc('x402-transactions').build({data:main});
  assert.match(total.answer,/once per provider per UTC day, including on Solana/);
  const sessions=getStatDoc('x402-vs-tempo-mpp').build({data:main});
  assert.match(sessions.answer,/settle several charges together/);
  assert.doesNotMatch(JSON.stringify(sessions),/one payment, one on-chain record/);
});
