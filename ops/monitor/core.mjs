import {radarIssues} from '../../scripts/commerce/radar-state.mjs'
import { validDay } from '../../scripts/dune/x402-contract.mjs'
import { completeX402Days, inspectX402Coverage, inspectX402Page, inspectPayaiSolana } from './coverage.mjs'
export const WORKFLOWS = ['Update Dune Data', 'Update Tempo Data', 'Update Web Sources', 'Update Dashboard']
const HOUR = 3600000
const age = (date, now) => (now - Date.parse(date)) / HOUR
const get = (object, path) => path.split('.').reduce((v, k) => v?.[k], object)
const queryHours = { x402Cumulative: 54, x402Daily: 54, x402Chains: 54, x402TokenSplit: 54, baseAgentic: 54, virtualsAcp: 54, erc8004Registry: 120, olas: 360 }

export function monitorHealthy(state, now, emailEnabled) {
  const today = new Date(now).toISOString().slice(0, 10)
  // By 08:17 UTC today's 07:17 check must have completed. The external
  // 08:47 watchdog must catch a missed run today, not only tomorrow.
  const todayRequired = now >= Date.parse(`${today}T08:17:00Z`)
  return emailEnabled && !state.deliveryError && age(state.lastDailyAt, now) < 30 &&
    (!todayRequired || String(state.lastDailyAt).slice(0, 10) === today)
}

export function inspectFeeds(feeds, previous = {}, now = Date.now()) {
  const issues = [], observations = {}
  const add = (id, detail) => issues.push({ id, detail })
  function freshness(id, stamp, hours) {
    const h = age(stamp, now)
    if (!Number.isFinite(h) || h < -1 || h > hours) add(id, `最后有效时间 ${stamp || '缺失'}；允许延迟 ${hours} 小时。`)
  }
  const utc = ms => new Date(ms).toISOString().slice(0,10)
  const today = utc(now)
  function through(key, day, minimum) {
    const id = 'through.'+key
    if (!validDay(day) || day>=today || day<minimum || (previous[id] && day<previous[id])) {
      add('coverage.'+key, key+' 最新完整日 '+(day||'未知')+'，要求至少覆盖至 '+minimum+'，上次有效日期 '+(previous[id]||'无')+'。')
    } else observations[id]=day
  }
  for (const name of ['canonical', 'apex', 'dashboard', 'tempo', 'web','extensions']) {
    if (!feeds[name] || feeds[name].error) add(`fetch.${name}`, `无法检查 ${name}：${feeds[name]?.error || '响应缺失'}`)
  }
  const data = feeds.canonical
  if (data && !data.error) {
    freshness('source.main',data.updatedAt,54)
    const coverageCheck = inspectX402Coverage(data, feeds.coinbaseRegistry, previous, now)
    const payai = inspectPayaiSolana(data, feeds.payaiSupported, previous['registry.payaiSolana'])
    issues.push(...coverageCheck.issues, ...payai.issues)
    if (payai.payers) observations['registry.payaiSolana'] = payai.payers
    issues.push(...inspectX402Page(data, feeds.x402Page, now))
    Object.assign(observations, coverageCheck.observations)
    for (const [key, hours] of Object.entries(queryHours)) {
      freshness(`source.${key}`, data.meta?.queries?.[key]?.executedAt, hours)
      const hold=data.meta?.queries?.[key]?.refreshHold
      if(hold) add(`hold.${key}`, `${key} 自动更新被保护规则暂停：${hold}。旧数据仍可展示，但需要处理后才能恢复。`)
    }
    // Coverage is independent of a recent successful query or overall updatedAt.
    // Midnight callbacks precede the scheduled Dune job (usually 02–04 UTC).
    // Require yesterday only after 06 UTC; daily watchdog runs at 07:17.
    const yesterday = new Date(now - 6 * HOUR - 86400000).toISOString().slice(0, 10)
    const completed = completeX402Days(data,now)
    through('x402Daily',completed.at(-1)?.day,yesterday)
    through('x402Chains',String(data.x402?.chainsAsOf||'').slice(0,10),yesterday)
    for (const field of ['x402.totalTxs', 'x402.totalVolume', 'baseAgentic.totalTxs', 'virtualsAcp.totalMemos', 'erc8004Registry.totalAgents', 'olas.totalTxs']) {
      const value = get(data, field)
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) add(`value.${field}`, `${field} 缺失或不是有效非负数。`)
      else {
        const prior = previous[field]
        if (prior > 0 && value < prior * .98) add(`drop.${field}`, `${field} 从 ${prior} 降到 ${value}，超过 2% 回退门槛。需核对口径或数据完整性。`)
        else observations[field] = value
      }
    }
    const daily = Array.isArray(data.x402?.daily) ? data.x402.daily : [], seen = new Set()
    const completeDates=new Set(completed.map(r=>r.day))
    for (const row of daily) {
      if (!row || !validDay(row.day) || seen.has(row.day) || !Number.isSafeInteger(row.txs) || row.txs < 0) add('shape.x402Daily', '日频出现无效日期、重复日期或无效计数。')
      if(row) seen.add(row.day)
    }
    for (let n = 1; n <= 7; n++) {
      const day = new Date(Date.parse(yesterday) - (n - 1) * 86400000).toISOString().slice(0, 10)
      if (!completeDates.has(day)) add('gap.x402Daily', `最近 7 个完整日中缺少 ${day}；不自动当成零交易。`)
    }
    if (!Array.isArray(data.x402?.chains) || !data.x402.chains.length || data.x402.chains.some(c => !c || !Number.isSafeInteger(c.txs) || c.txs < 0)) add('shape.x402Chains', '分链数据缺失或计数无效。')
    // Compare only settled versions; allow one hour for a new deployment/cache.
    for (const name of ['apex', 'dashboard']) {
      if (!feeds[name] || feeds[name].error) continue
      for (const key of Object.keys(queryHours)) {
        const current = data.meta?.queries?.[key], served = feeds[name].meta?.queries?.[key]
        if (current?.executionId && age(current.executedAt, now) > 1 && current.executionId !== served?.executionId) add(`publish.${name}.${key}`, `${name} 仍未展示 ${key} 的最新执行结果。`)
      }
      if (age(data.meta?.queries?.x402Chains?.executedAt, now) > 1 && JSON.stringify(data.x402?.chains) !== JSON.stringify(feeds[name].x402?.chains)) add(`publish.${name}.chainValues`, `${name} 分链数值与仓库已发布快照不一致。`)
    }
  }
  const ext = feeds.extensions
  if (ext && !ext.error) {
    freshness('source.extensions',ext.updatedAt,54)
    for (const key of ['acpV2','erc8004Sources']) {
      const run=ext.runs?.[key], cutoff=ext[key]?.asOf
      // Sparse activity can legitimately have no events on the final day.
      if(run?.ok!==true || !validDay(run.collectedDay) || run.collectedDay>today ||
         run.window?.end!==cutoff || !validDay(cutoff) || cutoff>=run.collectedDay ||
         !validDay(run.window?.start) || run.window.start>cutoff || !Array.isArray(ext[key]?.daily) ||
         ext[key].daily.some(r=>!validDay(r?.day) || r.day>cutoff)) {
        add('window.'+key,key+' 的采集状态、查询窗口或数据日期不一致。')
      } else through(key,cutoff,utc(now-72*HOUR))
    }
  }
  if (feeds.tempo && !feeds.tempo.error) freshness('source.tempo', feeds.tempo.updatedAt, 30)
  if (feeds.web && !feeds.web.error) {
    freshness('web.virtualsAggregates',feeds.web.virtuals?.aggregates?.asOf,72)
    const days=feeds.web.inferenceDemand?.days
    const inferenceEnd=Array.isArray(days)?days.filter(r=>validDay(r?.date)&&r.date<today).at(-1)?.date:null
    through('inferenceDemand',inferenceEnd,utc(now-72*HOUR))
    const watch=feeds.web.commerceMonitor
    if (watch) {
      if (!validDay(watch.date) || watch.date>today || watch.date<utc(now-7*86400000) ||
          !Number.isInteger(watch.total) || watch.total<1 || !Array.isArray(watch.failed))
        add('commerce.watch','官方公告超过 7 天未完成周检，或状态格式异常。')
      if (Array.isArray(watch.failed)) for(const failure of watch.failed) {
        if (failure?.failures>=2 && /^[a-z0-9-]{1,48}$/.test(failure.id))
          add('commerce.source.'+failure.id, failure.id+' 连续两次检查失败，请核对来源及格式。旧披露保留。')
      }
    }
    const radar = feeds.web.standardsAdoption
    const descriptions = {scan:'实际扫描日期缺失、无效或已超过 10 天', gap:'周度归档有缺口，采集器将按日期重试', latest:'最新统计与周度归档不一致', archive:'周度归档缺失或格式无效', comparison:'对比周与实际扫描周未对齐', revision:'同一周的数字发生变化，已保留原始值，待核实'}
    for(const key of radarIssues(radar,now)) add('radar.'+key, 'Cloudflare Radar '+descriptions[key]+'。')
    if(validDay(radar?.meta?.date)) {
      if(previous.radarWeek && radar.meta.date<previous.radarWeek) add('radar.regression','Radar 数据回退到 '+radar.meta.date+'。')
      else if(radar.meta.date<=today) observations.radarWeek=radar.meta.date
    }
    if(Array.isArray(feeds.web.staleSections)) for(const key of feeds.web.staleSections)
      add('fallback.'+key,key+' 本轮采集失败，仍在使用旧快照。')
    for (const key of ['agentTokens', 'x402Services', 'agentSupply', 'virtuals', 'devAdoption', 'masumi', 'solanaAgents', 'standardsAdoption', 'inferenceDemand', 'x402TokenSplit']) freshness(`web.${key}`, feeds.web[key]?.asOf, key === 'standardsAdoption' ? 192 : 54)
  }
  return { issues: [...new Map(issues.map(i => [i.id, i])).values()], observations: { ...previous, ...observations } }
}

export function inspectRuns(runs, now = Date.now()) {
  const issues = []
  for (const name of WORKFLOWS) {
    const all = runs.filter(r => r.name === name && r.head_branch === 'main').sort((a, b) => b.id - a.id)
    const completed = all.find(r => r.status === 'completed')
    if (!completed || age(completed.updated_at, now) > 30) issues.push({ id: `task.missing.${name}`, detail: `${name} 超过 30 小时没有完成记录。` })
    if (completed && completed.conclusion !== 'success') issues.push({ id: `task.failed.${name}`, detail: `${name} 状态：${completed.conclusion}。${completed.html_url}` })
  }
  return issues
}

// Trusted completion callbacks already arrive from GitHub Actions. Use them
// for the daily watchdog instead of an anonymous, IP-rate-limited API read.
export function inspectEvents(events = {}, now = Date.now()) {
  return inspectRuns(Object.entries(events).map(([name, event]) => ({
    name, id: event.id, head_branch: 'main', status: 'completed',
    conclusion: event.conclusion, updated_at: event.completedAt || event.at,
    html_url: `https://github.com/realdora/agenteconomy/actions/runs/${event.id}`,
  })), now).map(issue => issue.id.startsWith('task.missing.') ? {
    ...issue, detail: `${issue.id.slice('task.missing.'.length)} 超过 30 小时没有有效完成回调；请检查任务是否漏跑或回调投递失败。`,
  } : issue)
}

export function notificationPlan(state, issues, now, { test = false } = {}) {
  if (test) return { kind: 'test', ids: [], subject: '[Agent Economy] 监控测试邮件', text: '这是一封测试邮件，不代表生产故障。\n每日巡检一次；正常时不发邮件。异常首次通知，持续异常每天最多提醒一次，恢复后通知一次。' }
  const ids = [...new Set(issues.map(i => i.id))].sort()
  const notified = state.notifiedIds || []
  if (!ids.length && !notified.length) return null
  const newIssue = ids.some(id => !notified.includes(id))
  const recovery = !ids.length && notified.length > 0
  const reminder = ids.length && age(state.lastSentAt, now) >= 24
  if (!newIssue && !recovery && !reminder) return null
  const kind = recovery ? 'recovery' : newIssue ? 'alert' : 'reminder'
  return {
    kind, ids,
    subject: `[Agent Economy] ${recovery ? '监控异常已恢复' : newIssue ? '数据监控发现异常' : '数据异常仍未恢复'}`,
    text: recovery ? '此前通知的异常已通过本次检查。\nhttps://dashboard.agenteconomy.to/' :
      issues.map(i => `• ${i.detail}`).join('\n\n') + '\n\n影响：数据更新、归档或恢复能力可能受影响，具体范围见上方。Mini或备份异常不等于网站已停更。\n监控不会补零、修改生产数据或自动执行收费查询。\n运行记录：https://github.com/realdora/agenteconomy/actions\n分链页面：https://dashboard.agenteconomy.to/x402.html',
  }
}
