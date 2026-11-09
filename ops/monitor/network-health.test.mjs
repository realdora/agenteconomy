import test from 'node:test';import assert from 'node:assert/strict';import {summarizeSockets} from './network-health.mjs';
const row=(ip,port,state='TIME_WAIT')=>`tcp4 0 0 ${ip}.${port} 1.1.1.1.443 ${state} 0 0 1 1 node:123`;
test('counts unique ephemeral ports per source address, includes closing sockets, excludes listeners',()=>{
 const r=summarizeSockets([row('10.0.0.1',100),row('10.0.0.1',100),row('10.0.0.1',101,'FIN_WAIT_1'),row('10.0.0.2',102),row('10.0.0.1',103,'LISTEN')].join('\n'),100,107);
 assert.equal(r.ephemeralPorts,2);assert.equal(r.sockets,5);assert.equal(r.status,'warning');assert.equal(r.states.FIN_WAIT_1,1);
 assert.equal(summarizeSockets([100,101,102,103].map(p=>row('a',p)).join('\n'),100,107).status,'critical');
 assert.throws(()=>summarizeSockets('unrecognized output'));
 assert.equal(summarizeSockets(row('a',49152).replace('node:123','Codex (Service):123')).owners[0][0],'Codex (Service):123');
});
