// Runs on Mini; only sends a bounded operational summary to our existing Worker.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
const URL = 'https://agenteconomy-data-monitor.facto-sync-worker.workers.dev/mini'
const states = new Set(['healthy','error','running','catching-up','expired','disabled','missing'])
const status = s => states.has(s) ? s : 'missing'
const read = file => { try { if (fs.statSync(file).size > 1024**2) return {}; return JSON.parse(fs.readFileSync(file)) } catch { return {} } }
const atomic = (file,v) => { fs.writeFileSync(file+'.tmp',JSON.stringify(v,null,2)+'\n',{mode:0o600});fs.renameSync(file+'.tmp',file) }
// Read only immutable, local archive objects. Never open a URL or report paths,
// hashes, addresses, execution IDs or raw exception messages to the Worker.
export function archiveSummary(root, day) {
  const valid = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d
  try {
    if (!valid(day)) return null
    const prod = path.join(root,'production')
    function local(folder, file) {
      const dir = path.join(prod,folder)
      if (!fs.lstatSync(prod).isDirectory() || !fs.lstatSync(dir).isDirectory()) throw Error()
      const name = path.join(dir,file), stat = fs.lstatSync(name)
      if (!stat.isFile() || stat.size > 8*1024**2) throw Error()
      return fs.readFileSync(name)
    }
    function manifest(date) {
      const m = JSON.parse(local('days',date+'.json'))
      if (!m.complete || m.date !== date || m.version !== 1 || !Array.isArray(m.files) || m.files.length > 250) throw Error()
      return m
    }
    const current = manifest(day)
    function json(name) {
      const refs = current.files.filter(r=>r.file==='source/public/'+name+'.json')
      if (refs.length!==1 || !/^[a-f0-9]{64}$/.test(refs[0].sha256)) throw Error()
      const [ref] = refs, bytes = local('objects',ref.sha256+'.blob')
      if (bytes.length!==ref.bytes || createHash('sha256').update(bytes).digest('hex')!==ref.sha256) throw Error()
      return JSON.parse(bytes)
    }
    const data = json('data'), daily = data.meta.queries.x402Daily
    const executed = new Date(daily.executedAt).toISOString().slice(0,10)
    const updated = new Date(data.updatedAt).toISOString().slice(0,10)
    if (typeof daily.executionId!=='string' || !daily.executionId || daily.executionId!==current.queries.x402Daily.executionId ||
        !daily.executedAt || !data.updatedAt || executed>updated || updated>day) throw Error()
    let through = null
    for (const r of data.x402.daily) {
      if (!valid(r.day) || !Number.isSafeInteger(r.txs) || r.txs<0) throw Error()
      if (r.day<executed && (!through || r.day>through)) through=r.day
    }
    if (!through) throw Error()
    const previous = new Date(Date.parse(day)-86400000).toISOString().slice(0,10)
    let repeated = null
    if (fs.existsSync(path.join(prod,'days',previous+'.json'))) {
      const prior = manifest(previous).queries.x402Daily.executionId
      if (!prior || typeof prior!=='string') throw Error()
      repeated = prior===daily.executionId
    }
    const extensions = current.files.some(r=>r.file==='source/public/coverage-extensions.json')
    if (extensions) {
      const ext=json('coverage-extensions')
      if (!ext.runs || !ext.acpV2 || !ext.erc8004Sources || !Number.isFinite(Date.parse(ext.updatedAt))) throw Error()
    }
    return {updated,through,repeated,extensions}
  } catch { return null }
}

export function buildMiniReport(root, now = new Date(), outcome) {
  const tempo=read(path.join(root,'health.json')),archive=read(path.join(root,'production/health.json')),backup=read(path.join(root,'backup-health.json'))
  let free=null;try{const s=fs.statfsSync(root);free=Math.floor(s.bavail*s.bsize/1024**3*10)/10}catch{}
  const watch=read(path.join(root,'x402/watch-health.json'))
  const payai=watch.sources?.find(s=>s.id==='payai')
  const observation={status:payai?.status==='observed'?'healthy':'error',checkedAt:watch.checkedAt||null}
  const network=read(path.join(root,'network-health.json'))
  const networkReport=network.sampledAt?{network:{status:network.status,sampledAt:network.sampledAt,ephemeralPorts:network.ephemeralPorts,capacity:network.capacity,lastPressureAt:network.lastPressureAt||null,osVersion:network.osVersion,uptimeSeconds:network.uptimeSeconds}}:{}
  return {version:1,sentAt:now.toISOString(),diskFreeGiB:free,...networkReport,observation,
    tempo:{status:status(tempo.status),lastSuccessAt:tempo.lastSuccessAt||null,through:tempo.contiguousThrough||null},
    archive:{status:status(archive.status),lastSuccessDate:archive.lastSuccessDate||null,contents:archiveSummary(root,archive.lastSuccessDate)},
    backup:{status:status(['error','expired'].includes(outcome?.status)?outcome.status:backup.status),lastUploadDate:backup.lastUploadDate||null,archiveThrough:[...(backup.productionArchive?.datesIncluded||[])].sort().at(-1)||null,lastRestoredAt:backup.lastRestoredAt||null}}
}
export async function reportMini(root, {now=new Date(), outcome, fetcher=fetch, credentialFile=path.join(os.homedir(),'.config/agenteconomy-data-pilot/mini-monitor.json')}={}) {
  if(now.getUTCHours()<6)return {status:'waiting-for-daily-window'}
  const file=path.join(root,'mini-monitor-health.json'),previous=read(file),day=now.toISOString().slice(0,10)
  const payload=buildMiniReport(root,now,outcome)
  // Routine timestamps/disk drift do not produce another same-day heartbeat.
  const fingerprint=createHash('sha256').update(JSON.stringify({observation:{status:payload.observation.status,stale:!payload.observation.checkedAt||now-Date.parse(payload.observation.checkedAt)>36*3600000},tempo:payload.tempo.status,through:payload.tempo.through,archive:payload.archive,backup:payload.backup.status,uploaded:payload.backup.lastUploadDate,included:payload.backup.archiveThrough,restored:payload.backup.lastRestoredAt,lowDisk:payload.diskFreeGiB===null||payload.diskFreeGiB<40,network:payload.network?{status:payload.network.status,uptimeRisk:/^26\.[0-3](?:\.|$)/.test(payload.network.osVersion)&&payload.network.uptimeSeconds>=40*86400,recentPressure:!!payload.network.lastPressureAt&&now-Date.parse(payload.network.lastPressureAt)<86400000}:undefined})).digest('hex')
  if(previous.lastSentDate===day&&previous.fingerprint===fingerprint)return {status:'already-reported'}
  const attempts=previous.lastAttemptDate===day?previous.attemptsToday||0:0
  if(attempts>=3)return {status:'daily-report-limit'}
  const lock=path.join(root,'mini-monitor.lock')
  try{fs.writeFileSync(lock,JSON.stringify({pid:process.pid,at:now.toISOString()}),{flag:'wx',mode:0o600})}catch(e){if(e.code==='EEXIST')return {status:'locked'};throw e}
  let state={...previous,lastAttemptDate:day,attemptsToday:attempts+1,lastAttemptAt:now.toISOString()}
  try {
    atomic(file,state)
    const st=fs.lstatSync(credentialFile)
    if(st.isSymbolicLink()||!st.isFile()||(st.mode&0o077)||st.size>4096)throw Error('Private monitor credential unavailable')
    const config=JSON.parse(fs.readFileSync(credentialFile))
    if(config.url!==URL||!/^[a-f0-9]{64}$/.test(config.token))throw Error('Invalid monitor configuration')
    const r=await fetcher(URL,{method:'POST',headers:{Authorization:'Bearer '+config.token,'Content-Type':'application/json'},body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(20000)})
    if(!r.ok)throw Error('Monitor HTTP '+r.status)
    const response=await r.json();if(response.accepted!==true&&response.skipped!=='duplicate/older report')throw Error('Invalid monitor acknowledgement')
    state={...state,status:'healthy',lastSentDate:day,lastSentAt:now.toISOString(),fingerprint,externalAlertsConfigured:true};delete state.error;atomic(file,state)
    return {status:'reported',sentAt:state.lastSentAt}
  }catch(e){state={...state,status:'error',error:/^Monitor HTTP \d+$/.test(e.message)?e.message:'Monitor report failed; inspect local configuration/network'};atomic(file,state);return {status:'report-failed',error:state.error}}
  finally{fs.unlinkSync(lock)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const root=process.argv[2];if(!root)throw Error('Usage: node mini-reporter.mjs PILOT_ROOT');console.log(JSON.stringify(await reportMini(path.resolve(root)),null,2))}
