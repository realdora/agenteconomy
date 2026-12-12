const DAY = 86400000
const date = ms => new Date(ms).toISOString().slice(0, 10)
const validDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && date(Date.parse(v)) === v
const validStamp = v => typeof v === 'string' && v.length <= 40 && Number.isFinite(Date.parse(v))
const statuses = ['healthy', 'error', 'running', 'catching-up', 'expired', 'disabled', 'missing']
function shape(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(k => !fields.includes(k))) throw Error('Invalid Mini fields')
}
export function validateMini(payload, now = Date.now()) {
  shape(payload, ['version', 'sentAt', 'diskFreeGiB', 'tempo', 'archive', 'backup', 'network', 'observation'])
  if (payload.version !== 1 || !validStamp(payload.sentAt) || Date.parse(payload.sentAt) > now + 60000 || now - Date.parse(payload.sentAt) > 6 * 3600000) throw Error('Invalid Mini timestamp')
  if (payload.diskFreeGiB !== null && (!Number.isFinite(payload.diskFreeGiB) || payload.diskFreeGiB < 0 || payload.diskFreeGiB > 1000000)) throw Error('Invalid disk value')
  const schema = { tempo: ['status', 'lastSuccessAt', 'through'], archive: ['status', 'lastSuccessDate'], backup: ['status', 'lastUploadDate', 'archiveThrough', 'lastRestoredAt'] }
  for (const [name, fields] of Object.entries(schema)) {
    shape(payload[name], name==='archive' ? [...fields,'contents'] : fields)
    if (!statuses.includes(payload[name].status)) throw Error('Invalid Mini status')
    for (const field of fields.filter(f => f !== 'status')) {
      const value = payload[name][field]
      if (value === null) continue
      if (field.endsWith('At') ? !validStamp(value) || Date.parse(value) > now + 60000 : !validDate(value) || value > date(now)) throw Error('Invalid Mini coverage')
    }
  }
  // The old reporter omits contents. A new reporter sends null on read failure.
  const c=payload.archive.contents
  if (c!=null) {
    shape(c,['updated','through','repeated','extensions'])
    if (!validDate(payload.archive.lastSuccessDate) || !validDate(c.updated) || !validDate(c.through) ||
        c.updated>payload.archive.lastSuccessDate || c.through>=c.updated ||
        ![null,true,false].includes(c.repeated) || typeof c.extensions!=='boolean') throw Error('Invalid Mini archive contents')
  }
  if (payload.observation !== undefined) {
    const o=payload.observation;shape(o,['status','checkedAt']);
    if(!['healthy','error'].includes(o.status)||(o.checkedAt!==null&&(!validStamp(o.checkedAt)||Date.parse(o.checkedAt)>now+60000)))throw Error('Invalid observation status');
  }
  if (payload.network !== undefined) {
    const n=payload.network;
    shape(n,['status','sampledAt','ephemeralPorts','capacity','lastPressureAt','osVersion','uptimeSeconds']);
    if(!['healthy','warning','critical','error'].includes(n.status)||!validStamp(n.sampledAt)||Date.parse(n.sampledAt)>now+60000)throw Error('Invalid network sample');
    if(n.lastPressureAt!==null&&(!validStamp(n.lastPressureAt)||Date.parse(n.lastPressureAt)>now+60000))throw Error('Invalid network pressure timestamp');
    if((n.osVersion!==null&&(typeof n.osVersion!=='string'||!/^\d{1,2}\.\d{1,2}(?:\.\d{1,2})?$/.test(n.osVersion)))||(!(n.status==='error'&&n.uptimeSeconds===null)&&(!Number.isInteger(n.uptimeSeconds)||n.uptimeSeconds<0||n.uptimeSeconds>10*365*86400)))throw Error('Invalid network system info');
    if(n.status==='error') {if(n.ephemeralPorts!==null||n.capacity!==null)throw Error('Invalid network error');}
    else if(!Number.isInteger(n.ephemeralPorts)||!Number.isInteger(n.capacity)||n.ephemeralPorts<0||n.capacity<1||n.capacity>65535||n.ephemeralPorts>n.capacity)throw Error('Invalid network counts');
  }
  return payload
}
export async function readMini(request, now) {
  if (Number(request.headers.get('Content-Length')) > 4096 || !request.body) throw Error('Invalid Mini body size')
  const reader = request.body.getReader(), chunks = []; let length = 0
  try {
    for (;;) { const {done, value} = await reader.read(); if (done) break; length += value.length; if (length > 4096) throw Error('Mini body too large'); chunks.push(value) }
  } finally { await reader.cancel() }
  const bytes = new Uint8Array(length); let offset = 0
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length }
  return validateMini(JSON.parse(new TextDecoder().decode(bytes)), now)
}
export function inspectMini(record, now = Date.now()) {
  const issues = [], add = (id, detail) => issues.push({id:'mini.' + id, detail})
  const due = date(now - DAY)
  const p = record?.payload
  if (!p || !validStamp(record.receivedAt) || now - Date.parse(record.receivedAt) > 36 * 3600000 || now - Date.parse(p.sentAt) > 36 * 3600000) {
    add('heartbeat', `Mini 超过36小时没有有效健康摘要（最后收到：${record?.receivedAt || '从未收到'}）。请检查家里网络、电源、Tailscale及备份任务；网站可能仍正常更新。`)
  }
  if (p) {
    for (const [name, label] of [['tempo', 'Tempo影子采集'], ['archive', '每日生产归档'], ['backup', 'R2备份']]) {
      if (p[name].status !== 'healthy') add('status.' + name, `${label}最近状态为 ${p[name].status}，请检查 Mini 上对应任务记录。`)
    }
    if (!p.archive.lastSuccessDate || p.archive.lastSuccessDate < due) add('archive', `Mini生产归档应至少完成 ${due}；最近成功日期：${p.archive.lastSuccessDate || '缺失'}。`)
    const c=p.archive.contents, archived=p.archive.lastSuccessDate
    if (c===null && archived) add('archiveContents', '无法校验 Mini '+archived+' 日包的主数据或扩展文件，请检查本机归档。')
    if (c) {
      // The archive may run before today's publisher. Permit a one-cycle lag,
      // but flag reuse of the previous day's execution independently.
      if (c.repeated) add('archiveRepeat', 'Mini '+archived+' 与前一日日包使用相同的 x402 执行结果，完整日仅至 '+c.through+'。请核对归档和发布先后顺序。')
      if (c.through<date(Date.parse(archived)-2*DAY)) add('archiveLag', 'Mini '+archived+' 日包的 x402 完整日仅至 '+c.through+'，请核实数据更新。')
      if (!c.extensions) add('archiveExtensions', 'Mini '+archived+' 日包缺少 coverage-extensions.json。请核对扩展文件采集与备份。')
    }
    if (!p.backup.lastUploadDate || p.backup.lastUploadDate < due) add('backup', `R2备份应至少完成 ${due}；最近成功上传日期：${p.backup.lastUploadDate || '缺失'}。`)
    if (!p.backup.archiveThrough || p.backup.archiveThrough < due) add('backupCoverage', `R2已封存备份应包含至少 ${due} 的生产归档；实际仅至 ${p.backup.archiveThrough || '缺失'}。上传成功不代表最新归档已包含。`)
    if (!validStamp(p.backup.lastRestoredAt) || now-Date.parse(p.backup.lastRestoredAt)>35*DAY) add('restoreCheck', `超过35天未完成实际恢复验证（最近：${p.backup.lastRestoredAt || '缺失'}）。请用独立只读凭证下载备份并验证校验值及八项生产结果。`)
    // Morning monitor observes the previous day's Mini report. That report
    // needs complete Tempo coverage through its own previous UTC day.
    const tempoDue = date(now - 2 * DAY)
    if (!p.tempo.through || p.tempo.through < tempoDue || !validStamp(p.tempo.lastSuccessAt) || now - Date.parse(p.tempo.lastSuccessAt) > 42 * 3600000) add('tempo', `Mini Tempo影子数据应至少覆盖 ${tempoDue}；当前至 ${p.tempo.through || '缺失'}，最近成功 ${p.tempo.lastSuccessAt || '缺失'}。`)
    if (!Number.isFinite(p.diskFreeGiB) || p.diskFreeGiB < 40) add('disk', `Mini可用磁盘 ${p.diskFreeGiB ?? '未知'} GiB，归档/备份要求至少40 GiB。`)
  }
  if(p?.network) {
    const n=p.network;
    if(/^26\.[0-3](?:\.|$)/.test(n.osVersion)&&n.uptimeSeconds>=40*86400) add('networkUptime',`Mini 的 macOS ${n.osVersion} 存在约49.7天 TCP计时器缺陷，当前连续运行 ${(n.uptimeSeconds/86400).toFixed(1)} 天。请安排升级到含修复的系统版本；升级前应在40天内安排受控重启。不会自动重启。`);
    if(n.status==='error'||Date.parse(p.sentAt)-Date.parse(n.sampledAt)>5*60000) add('networkSample','Mini 网络资源采样异常或停止，请检查本地 network-health 任务。');
    else if(n.status!=='healthy'||n.ephemeralPorts>=n.capacity*.25||(n.lastPressureAt&&now-Date.parse(n.lastPressureAt)<48*3600000)) add('networkPressure',`Mini 临时端口曾达到预警阈值（25%）；本次 ${n.ephemeralPorts}/${n.capacity}，最近压力时间 ${n.lastPressureAt||n.sampledAt}。请检查本地 network-history.jsonl 的进程归属，避免再次耗尽。`);
  }
  if(p&&(!p.observation||p.observation.status!=='healthy'||!validStamp(p.observation.checkedAt)||now-Date.parse(p.observation.checkedAt)>36*3600000)) add('payaiObservation','PayAI 地址观察失败或超过36小时未更新，请检查 Mini 的 x402-watch 任务；生产统计不会自动添加地址。');
  // Server-owned deadlines still alert if Mini is offline or its jobs expire.
  for (const [id, label, end, lead] of [
    ['credential', 'R2上传凭证', '2027-12-10T00:00:00Z', 30],
    ['restoreCredential', 'R2只读恢复凭证', '2027-12-10T00:00:00Z', 30],
  ]) {
    const remaining = Date.parse(end) - now
    if (remaining <= lead * DAY) add('expiry.' + id, `${label}${remaining <= 0 ? '已到期' : '即将到期'}：${end.slice(0,10)}。需人工确认后续配置；监控不会自动续费、延长试用或替换凭证。`)
  }
  return issues
}
