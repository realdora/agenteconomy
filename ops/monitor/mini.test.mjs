import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {validateMini,readMini,inspectMini} from './mini.mjs'
import {notificationPlan} from './core.mjs'
import {buildMiniReport,reportMini} from './mini-reporter.mjs'
const now=Date.parse('2026-09-20T07:17:00Z')
const payload=()=>({version:1,sentAt:'2026-09-19T11:25:00Z',diskFreeGiB:90,observation:{status:'healthy',checkedAt:'2026-09-19T05:25:00Z'},tempo:{status:'healthy',lastSuccessAt:'2026-09-19T05:25:00Z',through:'2026-09-18'},archive:{status:'healthy',lastSuccessDate:'2026-09-19'},backup:{status:'healthy',lastUploadDate:'2026-09-19',archiveThrough:'2026-09-19',lastRestoredAt:'2026-09-19T15:35:00Z'}})
const record=()=>({receivedAt:'2026-09-19T11:25:01Z',payload:payload()})
test('network reports are optional for legacy clients, validated, and pressure stays visible',()=>{
 const r=record();r.payload.sentAt=r.receivedAt=new Date(now).toISOString();
 assert.doesNotThrow(()=>validateMini(r.payload,now));
 r.payload.network={status:'healthy',sampledAt:new Date(now).toISOString(),ephemeralPorts:32,capacity:16384,lastPressureAt:null,osVersion:'26.3',uptimeSeconds:3600};
 assert.doesNotThrow(()=>validateMini(r.payload,now));assert(!inspectMini(r,now).some(i=>i.id.startsWith('mini.network')));
 r.payload.network.uptimeSeconds=40*86400;assert(inspectMini(r,now).some(i=>i.id==='mini.networkUptime'));
 r.payload.network.osVersion='26.7.2';assert(!inspectMini(r,now).some(i=>i.id==='mini.networkUptime'));
 r.payload.network.lastPressureAt=new Date(now-3600000).toISOString();
 assert(inspectMini(r,now).some(i=>i.id==='mini.networkPressure'));
 r.payload.network.sampledAt=new Date(now-600000).toISOString();
 assert(inspectMini(r,now).some(i=>i.id==='mini.networkSample'));
 r.payload.network.ephemeralPorts=20000;assert.throws(()=>validateMini(r.payload,now));
 r.payload.network.ephemeralPorts=32;r.payload.network.token='secret';assert.throws(()=>validateMini(r.payload,now));
})
test('normal previous-day report passes morning check; healthy is silent',()=>{assert.deepEqual(inspectMini(record(),now),[]);assert.equal(notificationPlan({},[],now),null)})
test('offline Mini is caught externally; fresh heartbeat cannot mask stale archive or missing R2 contents',()=>{
 const r=record();assert(inspectMini(r,now+86400000).some(i=>i.id==='mini.heartbeat'))
 r.payload.sentAt=r.receivedAt=new Date(now).toISOString();r.payload.archive.lastSuccessDate='2026-09-17';r.payload.backup.archiveThrough='2026-09-17'
 const ids=inspectMini(r,now).map(i=>i.id);assert(ids.includes('mini.archive'));assert(ids.includes('mini.backupCoverage'));assert(!ids.includes('mini.backup'))
})
test('failure, disk floor and expired pilot remain visible even if Mini stops sending',()=>{
 const r=record();r.payload.backup.status='error';r.payload.diskFreeGiB=39
 assert(inspectMini(r,now).some(i=>i.id==='mini.status.backup'));assert(inspectMini(r,now).some(i=>i.id==='mini.disk'))
 assert(!inspectMini(null,Date.parse('2026-10-05T07:17:00Z')).some(i=>i.id==='mini.expiry.archive'))
 assert(!inspectMini(null,Date.parse('2026-10-11T07:17:00Z')).some(i=>i.id==='mini.expiry.archive'))
 assert(!inspectMini(null,Date.parse('2026-10-12T07:17:00Z')).some(i=>i.id.startsWith('mini.expiry.')))
 assert(!inspectMini(null,Date.parse('2026-11-11T00:00:00Z')).some(i=>i.id.startsWith('mini.expiry.')))
 assert(!inspectMini(null,Date.parse('2026-11-29T23:59:59Z')).some(i=>i.id.startsWith('mini.expiry.')))
 for(const id of ['mini.expiry.credential','mini.expiry.restoreCredential']) {
  assert(inspectMini(null,Date.parse('2027-11-15T00:00:00Z')).some(i=>i.id===id && i.detail.includes('即将到期')))
  assert(inspectMini(null,Date.parse('2027-12-10T00:00:00Z')).some(i=>i.id===id && i.detail.includes('已到期')))
 }
})
test('monthly restore verification is monitored independently of upload health',()=>{
 const r=record();r.payload.backup.lastRestoredAt=null;
 assert(inspectMini(r,now).some(i=>i.id==='mini.restoreCheck'));
 r.payload.backup.lastRestoredAt=new Date(now-34*86400000).toISOString();
 assert(!inspectMini(r,now).some(i=>i.id==='mini.restoreCheck'));
 r.payload.backup.lastRestoredAt=new Date(now-36*86400000).toISOString();
 assert(inspectMini(r,now).some(i=>i.id==='mini.restoreCheck'));
});
test('infrastructure incidents use existing once-daily reminders and single recovery',()=>{
 const issues=inspectMini(null,now),first=notificationPlan({},issues,now);assert.equal(first.kind,'alert')
 const state={notifiedIds:first.ids,lastSentAt:new Date(now).toISOString()}
 assert.equal(notificationPlan(state,issues,now+23*3600000),null);assert.equal(notificationPlan(state,issues,now+86400000).kind,'reminder');assert.equal(notificationPlan(state,[],now+86400000).kind,'recovery')
})
test('ingest rejects future, old, extra sensitive fields and oversized bodies',async()=>{
 const p=payload();p.sentAt=new Date(now).toISOString();assert.deepEqual(validateMini(p,now),p)
 assert.throws(()=>validateMini({...p,token:'secret'},now));assert.throws(()=>validateMini({...p,sentAt:new Date(now+120000).toISOString()},now));assert.throws(()=>validateMini(payload(),now))
 await assert.rejects(readMini(new Request('https://x',{method:'POST',body:'x'.repeat(5000)}),now));assert.deepEqual(await readMini(new Request('https://x',{method:'POST',body:JSON.stringify(p)}),now),p)
})
test('sender excludes secrets, sends once, allows state recovery, caps failures and never changes backup state',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'ae-mini-report-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));fs.mkdirSync(path.join(root,'production'))
 const p=payload();fs.writeFileSync(path.join(root,'health.json'),JSON.stringify({status:'healthy',lastSuccessAt:p.tempo.lastSuccessAt,contiguousThrough:p.tempo.through,error:'secret'}));fs.writeFileSync(path.join(root,'production/health.json'),JSON.stringify(p.archive));
 const backup={status:'healthy',lastUploadDate:'2026-09-19',productionArchive:{datesIncluded:['2026-09-19']},apiKey:'do-not-send'};fs.writeFileSync(path.join(root,'backup-health.json'),JSON.stringify(backup))
 const credentialFile=path.join(root,'private.json');fs.writeFileSync(credentialFile,JSON.stringify({url:'https://agenteconomy-data-monitor.facto-sync-worker.workers.dev/mini',token:'a'.repeat(64)}),{mode:0o600})
 let calls=0;const opts={now:new Date('2026-09-19T15:00:00Z'),credentialFile,fetcher:async(url,o)=>{calls++;assert(!o.body.includes('do-not-send'));assert(!o.body.includes('secret'));return Response.json({accepted:true})}}
 assert.equal((await reportMini(root,opts)).status,'reported');assert.equal((await reportMini(root,opts)).status,'already-reported');assert.equal(calls,1)
 backup.lastRestoredAt='2026-09-19T14:00:00Z';fs.writeFileSync(path.join(root,'backup-health.json'),JSON.stringify(backup));
 assert.equal((await reportMini(root,opts)).status,'reported');assert.equal(calls,2)
 assert.equal((await reportMini(root,{...opts,outcome:{status:'error'}})).status,'reported');assert.equal((await reportMini(root,opts)).status,'daily-report-limit')
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root,'backup-health.json'))),backup)
 const tomorrow={...opts,now:new Date('2026-09-20T15:00:00Z'),fetcher:async()=>{throw Error('secret network details')}};assert.equal((await reportMini(root,tomorrow)).status,'report-failed');assert(!fs.readFileSync(path.join(root,'mini-monitor-health.json'),'utf8').includes('secret network details'))
})

test('PayAI observation detects stopped, missing and failed observer independently of fresh heartbeat',()=>{
 const r=record();assert(!inspectMini(r,now).some(x=>x.id==='mini.payaiObservation'));
 r.payload.observation.checkedAt=new Date(now-37*3600000).toISOString();assert(inspectMini(r,now).some(x=>x.id==='mini.payaiObservation'));
 r.payload.observation={status:'error',checkedAt:new Date(now).toISOString()};assert(inspectMini(r,now).some(x=>x.id==='mini.payaiObservation'));
 r.payload.sentAt=new Date(now).toISOString();assert.equal(validateMini(r.payload,now),r.payload);
 r.payload.observation.token='secret';assert.throws(()=>validateMini(r.payload,now));
 delete r.payload.observation;assert(inspectMini(r,now).some(x=>x.id==='mini.payaiObservation'));
})
test('uptime unavailable is accepted only as a failed network sample',()=>{
 const r=record();r.payload.sentAt=r.receivedAt=new Date(now).toISOString()
 r.payload.network={status:'error',sampledAt:r.payload.sentAt,ephemeralPorts:null,capacity:null,lastPressureAt:null,osVersion:null,uptimeSeconds:null}
 assert.doesNotThrow(()=>validateMini(r.payload,now))
 assert(inspectMini(r,now).some(i=>i.id==='mini.networkSample'))
 Object.assign(r.payload.network,{status:'healthy',ephemeralPorts:1,capacity:100})
 assert.throws(()=>validateMini(r.payload,now))
})

test('archive contents distinguish repeated executions, late publication and missing extensions',()=>{
 const r=record(),p=r.payload
 p.sentAt=r.receivedAt=new Date(now).toISOString()
 const c=p.archive.contents={updated:'2026-09-18',through:'2026-09-17',repeated:true,extensions:false}
 const ids=()=>inspectMini(r,now).map(i=>i.id)
 validateMini(p,now)
 assert.deepEqual(ids(),['mini.archiveRepeat','mini.archiveExtensions'])
 c.extensions=true;c.repeated=false
 assert.deepEqual(ids(),[])
 c.through='2026-09-16'
 assert.deepEqual(ids(),['mini.archiveLag'])
 for(const bad of [{through:c.updated},{updated:'2026-09-20'},{repeated:'true'},{extensions:null},{raw:'sensitive'}]){
   p.archive.contents={...c,...bad}
   assert.throws(()=>validateMini(p,now))
 }
 p.archive.contents=null
 assert.doesNotThrow(()=>validateMini(p,now))
 assert.deepEqual(ids(),['mini.archiveContents'])
 delete p.archive.contents
 assert.deepEqual(ids(),[])
})

test('local snapshot checks digests, excludes partial days and reports no raw data',async t=>{
 const {createHash}=await import('node:crypto')
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'ae-contents-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const prod=path.join(root,'production')
 for(const sub of ['days','objects'])fs.mkdirSync(path.join(prod,sub),{recursive:true})
 const put=(name,data)=>{
   const bytes=Buffer.from(JSON.stringify(data))
   const sha256=createHash('sha256').update(bytes).digest('hex')
   fs.writeFileSync(path.join(prod,'objects',sha256+'.blob'),bytes)
   return {file:'source/public/'+name+'.json',bytes:bytes.length,sha256}
 }
 const report=()=>buildMiniReport(root,new Date(now)).archive.contents
 const day='2026-12-11',executionId='test-private-id'
 const queries={x402Daily:{executionId,executedAt:'2026-12-10T12:00:00Z'}}
 const data=put('data',{updatedAt:'2026-12-10T13:00:00Z',meta:{queries},x402:{daily:[
   {day:'2026-12-09',txs:236226},{day:'2026-12-10',txs:1}]}})
 const write=(date,files)=>fs.writeFileSync(path.join(prod,'days',date+'.json'),JSON.stringify({date,version:1,complete:true,queries,files}))
 fs.writeFileSync(path.join(prod,'health.json'),JSON.stringify({lastSuccessDate:day}))
 write(day,[data])
 const expected={updated:'2026-12-10',through:'2026-12-09',repeated:null,extensions:false}
 assert.deepEqual(report(),expected)
 write('2026-12-10',[data])
 assert.deepEqual(report(),{...expected,repeated:true})
 const ext=put('coverage-extensions',{updatedAt:'2026-12-10',runs:{},acpV2:{},erc8004Sources:{}})
 write(day,[data,ext])
 assert.deepEqual(report(),{...expected,repeated:true,extensions:true})
 fs.writeFileSync(path.join(prod,'objects',ext.sha256+'.blob'),'{}')
 assert.equal(report(),null)
 write(day,[data,data])
 assert.equal(report(),null)
 write(day,[{...data,sha256:'../../secret'}])
 assert.equal(report(),null)
})
