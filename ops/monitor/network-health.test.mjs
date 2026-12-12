import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {summarizeSockets,sample} from './network-health.mjs';
const row=(ip,port,state='TIME_WAIT')=>`tcp4 0 0 ${ip}.${port} 1.1.1.1.443 ${state} 0 0 1 1 node:123`;
test('counts unique ephemeral ports per source address, includes closing sockets, excludes listeners',()=>{
 const r=summarizeSockets([row('10.0.0.1',100),row('10.0.0.1',100),row('10.0.0.1',101,'FIN_WAIT_1'),row('10.0.0.2',102),row('10.0.0.1',103,'LISTEN')].join('\n'),100,107);
 assert.equal(r.ephemeralPorts,2);assert.equal(r.sockets,5);assert.equal(r.status,'warning');assert.equal(r.states.FIN_WAIT_1,1);
 assert.equal(summarizeSockets([100,101,102,103].map(p=>row('a',p)).join('\n'),100,107).status,'critical');
 assert.throws(()=>summarizeSockets('unrecognized output'));
 assert.equal(summarizeSockets(row('a',49152).replace('node:123','Codex (Service):123')).owners[0][0],'Codex (Service):123');
});
test('collector snapshots record healthy data, preserve errors and bound evidence history',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'ae-network-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const clock=t.mock.method(os,'uptime',()=>3600);
 const input={first:49152,last:65535,tcp:row('a',50000),osVersion:'27.2'};
 const now=new Date('2026-11-10T02:00:00Z');
 const healthy=sample(root,now,input);assert.equal(healthy.status,'healthy');assert.equal(healthy.ephemeralPorts,1);assert.equal(healthy.osVersion,'27.2');
 assert.equal(sample(root,now,{...input,tcp:''}).status,'error');
 assert.equal(sample(root,now,{error:'collector-failed'}).status,'error');
 assert.equal(sample(root,now,{...input,first:0}).status,'error');
 clock.mock.mockImplementationOnce(()=>{throw Error('uptime unavailable')});
 const unavailable=sample(root,now,input);assert.equal(unavailable.status,'error');assert.equal(unavailable.uptimeSeconds,null);
 fs.writeFileSync(path.join(root,'network-history.jsonl'),Array(1500).fill(JSON.stringify(healthy)).join('\n')+'\n');
 sample(root,now,input);assert.equal(fs.readFileSync(path.join(root,'network-history.jsonl'),'utf8').trim().split('\n').length,1440);
});
