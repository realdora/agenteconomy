// Local-only sampler: no HTTP requests, credentials, process termination or sysctl writes.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
export function summarizeSockets(raw, first=49152, last=65535) {
  const states={}, owners={}, addresses=new Map();let sockets=0;
  for(const line of raw.split('\n')) {
    const c=line.trim().split(/\s+/);if(!/^tcp[46]$/.test(c[0])||c.length<6)continue;
    sockets++;const state=c[5];states[state]=(states[state]||0)+1;
    const tail=c.slice(10),pidEnd=tail.findIndex(v=>/:\d+$/.test(v));
    const owner=pidEnd>=0?tail.slice(0,pidEnd+1).join(' '):'unknown';owners[owner]=(owners[owner]||0)+1;
    const end=c[3].lastIndexOf('.'),ip=c[3].slice(0,end),port=Number(c[3].slice(end+1));
    if(Number.isInteger(port)&&port>=first&&port<=last&&state!=='LISTEN') {
      if(!addresses.has(ip))addresses.set(ip,new Set());addresses.get(ip).add(port);
    }
  }
  if(!sockets)throw Error('No TCP records; refusing a false healthy sample');
  const ephemeralPorts=Math.max(0,...[...addresses.values()].map(s=>s.size)),capacity=last-first+1;
  return {status:ephemeralPorts>=capacity*.5?'critical':ephemeralPorts>=capacity*.25?'warning':'healthy',
    sockets,ephemeralPorts,capacity,states,owners:Object.entries(owners).sort((a,b)=>b[1]-a[1]).slice(0,10)};
}
export function sample(root,now=new Date()) {
  const file=path.join(root,'network-health.json'),history=path.join(root,'network-history.jsonl');
  let previous={};try{previous=JSON.parse(fs.readFileSync(file,'utf8'))}catch{}
  let result;
  try {
    const run=(cmd,args)=>execFileSync(cmd,args,{encoding:'utf8',timeout:10000,maxBuffer:16*1024**2});
    const first=Number(run('/usr/sbin/sysctl',['-n','net.inet.ip.portrange.first']).trim());
    const last=Number(run('/usr/sbin/sysctl',['-n','net.inet.ip.portrange.last']).trim());
    if(!Number.isInteger(first)||!Number.isInteger(last)||first<1||last>65535||first>=last)throw Error('Invalid port range');
    result={...summarizeSockets(run('/usr/sbin/netstat',['-anv','-p','tcp']),first,last),sampledAt:now.toISOString(),osVersion:run('/usr/bin/sw_vers',['-productVersion']).trim(),uptimeSeconds:Math.floor(os.uptime())};
    result.lastPressureAt=result.status==='healthy'?previous.lastPressureAt||null:result.sampledAt;
  }catch{result={status:'error',sampledAt:now.toISOString(),ephemeralPorts:null,capacity:null,lastPressureAt:previous.lastPressureAt||null,osVersion:null,uptimeSeconds:Math.floor(os.uptime())};}
  fs.writeFileSync(file+'.tmp',JSON.stringify(result,null,2)+'\n',{mode:0o600});fs.renameSync(file+'.tmp',file);
  // Retain ~24 hours of per-minute evidence; bounded even after a long outage.
  let rows=[];try{rows=fs.readFileSync(history,'utf8').trim().split('\n').slice(-1439)}catch{}
  fs.writeFileSync(history+'.tmp',[...rows,JSON.stringify(result)].join('\n')+'\n',{mode:0o600});fs.renameSync(history+'.tmp',history);
  return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  const root=process.argv[2];if(!root)throw Error('Usage: network-health.mjs PILOT_ROOT');
  sample(root);
}
