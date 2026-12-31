import {tempoDays} from '../../scripts/quality/tempo.mjs'
import {dualCoverage} from '../../scripts/quality/tempo-contracts.mjs'
import {radarIssues} from '../../scripts/commerce/radar-state.mjs'
import {validCatalog,reportedCatalog,referenceMargin,independentCatalog,dated} from '../../scripts/quality/catalog-health.mjs'
import {expectedArchive,usableTotals} from '../../scripts/quality/virtuals-history.mjs'
import {registryReview} from '../../scripts/quality/registry-review.mjs'
import { validDay } from '../../scripts/dune/x402-contract.mjs'
import { completeX402Days, inspectX402Coverage, inspectX402Page, inspectPayaiSolana } from './coverage.mjs'
export const WORKFLOWS = ['Update Dune Data', 'Update Tempo Data', 'Update Web Sources', 'Update Dashboard']
const webSections = ['agentTokens', 'x402Services', 'agentSupply', 'devAdoption', 'masumi', 'solanaAgents', 'standardsAdoption', 'inferenceDemand', 'x402TokenSplit']
const virtualsLabels = {launches:'上线量',registrations:'ACP 注册量',aggregates:'ACP 平台汇总'}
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

// Failed scans are counted by the producer, never per site build or inspection.
function ordinaryShift(s) {
  return s?.guard===32 && Number.isSafeInteger(s.offset) && s.offset>0 &&
    (s.offset%970===0 || s.offset%990===0) &&
    [s.before,s.after].every(n=>Number.isSafeInteger(n) && Math.abs(n)<=8) &&
    (s.before!==0 || s.after!==0)
}

// Pre-split feeds used one attempt counter and stored the declaration on
// the walk. Interpret that evidence only while reading old snapshots.
function legacyCatalog(web,now,previousReport) {
  const cat=web.x402Services, check=web.x402CatalogCheck
  const stale=Array.isArray(web.staleSections) && web.staleSections.includes('x402Services')
  const hours=age(cat?.asOf,now)
  const invalid=!Number.isFinite(hours) || hours< -1 || !validCatalog(cat) ||
    (web.staleSections!=null && !Array.isArray(web.staleSections)) ||
    (check && (!Number.isSafeInteger(check.failedScans) || check.failedScans<0 ||
      Boolean(stale)!==(check.failedScans>0) || !(Date.parse(check.checkedAt)>=Date.parse(cat.asOf)) ||
      age(check.checkedAt,now)< -1))
  if(invalid) return {id:'web.catalogIntegrity',detail:'x402 服务目录缺少可核验的快照或分页证据异常。'}
  const count=check?.failedScans
  const shifted=check?.problem==='page-shift' && ordinaryShift(check.shift)
  const t=check?.tail
  const overflow=['unstable-page','unverified','tail-shift','reference-drift'].includes(check?.problem) && t?.limit===970 &&
    [t.total,t.offset,t.expected,t.received].every(Number.isSafeInteger) &&
    t.total>=4000 && t.total<=200000 && t.offset>0 && t.offset%970===0 &&
    t.total-t.offset===t.expected && t.expected>0 && t.received>t.expected && t.received<=t.limit
  const report=reportedCatalog(web)
  const invalidReport=check?.reported!==undefined && !report
  if(invalidReport)return {id:'web.catalogIntegrity',detail:'Coinbase 目录声明的总数或时间无效，请核对本轮来源。'}
  const misses=check?.missingReports ?? count
  if(check?.missingReports!==undefined &&
     (report || !Number.isSafeInteger(misses) || misses<1 || misses>count))
    return {id:'web.catalogIntegrity',detail:'Coinbase 目录的缺报计数无效。'}
  if(!stale && report && age(report.asOf,now)<24)return
  const moving=check?.problem==='tail-shift' && overflow && report?.total===t.total &&
    Number.isSafeInteger(t.matched) && t.matched>=32 && t.matched>t.expected &&
    t.received>t.matched && t.received-t.matched<=32 &&
    t.received-t.expected<=Math.min(100,Math.floor(t.total/500))
  // Only a same-walk reference can show a small discrepancy. Comparing
  // today's declaration with an older accepted snapshot would mix dates.
  const ref=check?.reference
  const minor=check?.problem==='reference-drift' && overflow && report?.total===t.total && ref!=null &&
    [ref.returned,ref.distinct,ref.repeatAt,t.matched].every(Number.isSafeInteger) &&
    t.matched>t.expected && t.received>=t.matched && t.received-t.matched<=referenceMargin(t.total) &&
    ref.returned===t.offset+t.matched && ref.distinct>=t.total && ref.distinct-t.total<=referenceMargin(t.total) &&
    (ref.repeatAt===0 ? ref.returned===ref.distinct :
      ref.returned===ref.distinct+1 && ref.repeatAt>0 && ref.repeatAt<=t.offset && ref.repeatAt%t.limit===0)
  // A walk is optional for the listing total. A failed walk never renews
  // the age of the domain breakdown and cannot stand in for a missing total.
  const transient=(!!report && check?.problem==='url-change') || ['total-drift','unstable-page','repeated-url','unavailable'].includes(check?.problem) ||
    shifted || moving || minor
  const referenceOnly=stale && transient && !!report && age(report.asOf,now)<24
  const sinceReport=age(previousReport?.asOf ?? cat.asOf,now)
  const deferCatalog=referenceOnly || (stale && transient && !report && misses===1 && sinceReport<24)
  const reasons=new Map([
    ['total-drift','扫描时目录总数变化。'],
    ['unstable-page','分页返回条数不稳定。'],
    ['url-change','两次核对的服务网址或顺序不同。'],
    ['identity-change','同一网址的服务标识、条款或其他关键字段变化，请核对。'],
    ['invalid-format','Coinbase 目录格式异常，请检查返回字段。'],
    ['unavailable','Coinbase 目录请求未完成。'],
    ['repeated-url','独立复核仍发现重复网址。']
  ])
  const reason=minor?'Coinbase 报告 '+report.total+' 条，同一轮核对到 '+ref.distinct+' 个不同网址。':
    !stale?'快照已满 24 小时。':shifted?'已确认相邻分页错位。':
    moving?'Coinbase 分页位置变动，末尾 '+t.matched+' 条记录顺序一致，完整目录仍待复核。':
    overflow?'Coinbase 目录声明共 '+t.total+' 条，尾页应有 '+t.expected+' 条，实际返回 '+t.received+
      ' 条，多出 '+(t.received-t.expected)+' 条。已保留上次通过校验的目录。':
    reasons.get(check?.problem) || '无法核验本轮目录，请检查采集记录。'
  const oldReport=report && age(report.asOf,now)>=24
  const subject=oldReport?'Coinbase 官方目录总数已满 24 小时未更新。':
    report?'x402 提供方域名统计暂未更新。':'x402 服务目录缺少 Coinbase 官方总数。'
  return {id:stale?'fallback.x402Services':'web.x402Services',...(deferCatalog?{deferCatalog:true}:{}),
    ...(referenceOnly?{referenceOnly:true,weekly:hours>=72}:{}),
    signals:stale && !transient?['delay',reasons.has(check?.problem)?check.problem:'unverified']:['delay'],
    detail:subject+reason+(!report && misses?'连续 '+misses+' 次未取得官方总数。':
      count?'连续 '+count+' 次未通过检查。':'')+
      (report?'Coinbase 于 '+report.asOf+' 报告 '+report.total+' 条服务。':'')+
      '上次核验于 '+cat.asOf+'，共 '+cat.uniqueProviders+' 个域名。'+
      (typeof check?.runId==='string' && /^[1-9]\d{0,19}$/.test(check.runId)?
        ' https://github.com/realdora/agenteconomy/actions/runs/'+check.runId:'')}
}

const runLink=id=>typeof id==='string' && /^[1-9]\d{0,19}$/.test(id)
  ?' https://github.com/realdora/agenteconomy/actions/runs/'+id:''

// Each issue follows the affected data. A skipped day or a different page
// error cannot close a previously observed identity conflict.
function dailyCatalog(web,report,now,add) {
  const cat=web.x402Services, c=web.x402CatalogCheck, scan=c.scan
  const misses=c.missingReports??0
  const run=runLink(c.runId), detailRun=runLink(scan?.runId)
  const order=(a,b)=>dated(a) && dated(b) && Date.parse(a)<=Date.parse(b)
  const validClock=order(c.startedAt,c.checkedAt) && age(c.checkedAt,now)>=-1
  const current=report && validClock && age(report.asOf,now)<24
  const old=report?'Coinbase 于 '+report.asOf+' 报告 '+report.total+' 条服务。':'当前没有可信的官方总数。'
  const badReport=!validClock || (c.reported!==undefined && !report) ||
    !Number.isSafeInteger(misses) || misses<0 ||
    (!!c.reportProblem !== (misses>0)) ||
    (c.reportProblem && !['unavailable','invalid-format','regression'].includes(c.reportProblem)) ||
    (report && !misses && Date.parse(report.asOf)<Date.parse(c.startedAt))
  if(badReport || c.reportProblem==='invalid-format'){
    add('web.catalogReportInvalid','Coinbase 官方总数或时间格式异常，请检查首页响应及保存记录。'+
      (badReport?'':old)+run)
  }else if(c.reportProblem==='regression'){
    add('web.catalogRegression','Coinbase 官方总数的观测时间回退，保留原记录。'+old+run)
  }else if(!report || !current || misses>=2){
    add('web.x402Services','Coinbase 目录总数未更新。'+
      (misses?'连续 '+misses+' 次未取得官方总数。':'')+
      (report && !current?'上次有效记录已满 24 小时。':'')+old+run)
  }else if(misses){
    add('fallback.x402Services','本轮未取得 Coinbase 官方总数。'+old+run,{deferCatalog:true})
  }

  const stale=Array.isArray(web.staleSections) && web.staleSections.includes('x402Services')
  const valid=validCatalog(cat) && order(cat?.asOf,scan?.checkedAt) &&
    order(scan?.startedAt,scan?.checkedAt) && order(scan.checkedAt,c.checkedAt) &&
    Number.isSafeInteger(c.failedScans) && c.failedScans>=0 &&
    (web.staleSections==null || Array.isArray(web.staleSections)) &&
    stale===(c.failedScans>0) && stale===Boolean(c.problem) &&
    (stale || scan.legacy || order(scan.startedAt,cat.asOf)) &&
    (!c.risks || (stale && Object.keys(c.risks).every(k=>['identity-change','invalid-format'].includes(k))))
  if(!valid)add('web.catalogIntegrity','Bazaar 域名快照、核验时间或分页证据异常，请检查已保存的明细。'+detailRun)
  for(const [kind,id,reason] of [
    ['identity-change','web.catalogIdentity','同一服务的关键字段不一致。请核对服务标识和收款条款。'],
    ['invalid-format','web.catalogFormat','明细格式或扫描证据异常。请检查返回字段。']
  ]){
    if(c.problem!==kind && !c.risks?.[kind])continue
    const sourceRun=c.risks?.[kind]?.runId??scan?.runId
    add(id,'Bazaar 已拒绝这批明细。'+reason+runLink(sourceRun),{sourceRun})
  }
  if(!valid || !stale)return
  const reasons={
    'total-drift':'翻页时目录总数变动。','repeated-url':'不同分页返回了重复网址。',
    'unstable-page':'分页返回条数不稳定。','url-change':'两遍网址集合或顺序不同。',
    'page-shift':'相邻分页错位。','tail-shift':'尾页位置发生变化。',
    'reference-drift':'末页条数与声明不同。','unavailable':'明细请求未完成。',
    'unverified':'明细未通过分页核验。'
  }
  if(!Object.hasOwn(reasons,c.problem)){
    if(!['identity-change','invalid-format'].includes(c.problem))
      add('web.catalogIntegrity','Bazaar 返回未知的明细错误，请检查采集记录。'+detailRun)
    return
  }
  const d=scan.difference
  const change=d && c.problem==='url-change' && [d.only970?.urls,d.only990?.urls].every(Number.isSafeInteger)
    ?'两遍分别有 '+d.only970.urls+' 和 '+d.only990.urls+' 个网址只出现一次。':''
  add('web.catalogReference',old+'域名上次核验于 '+cat.asOf+'，共 '+cat.uniqueProviders+' 个域名。'+
    reasons[c.problem]+change+'已保留旧明细。'+detailRun,
    {referenceOnly:true,weekly:!!current && !misses && !badReport && !c.risks && age(cat.asOf,now)>=72})
}

export function inspectBazaar(web,previous={},now=Date.now()) {
  const issues=[],observations={}
  const add=(id,detail,flags={})=>issues.push({id,detail,...flags})
  const c=web.x402CatalogCheck, report=reportedCatalog(web)
  const prior=previous.bazaarReport
  if(independentCatalog(c)){
    dailyCatalog(web,report,now,add)
    // An unchanged scan time promises the exact same verified breakdown.
    // A routine republish or a different official total must not alter it.
    if(!issues.some(i=>i.id==='web.catalogIntegrity')){
      const cat=web.x402Services, before=previous.bazaarReference
      const next={asOf:cat.asOf,domains:cat.uniqueProviders,rows:cat.totalListings,
        share:cat.top2ListingSharePct??cat.top2SharePct??null,sha256:cat.walk.sha256}
      if(before && Date.parse(next.asOf)<Date.parse(before.asOf))
        add('web.catalogIntegrity','Bazaar 域名核验时间从 '+before.asOf+' 回退到 '+next.asOf+'。请检查保存的快照。'+runLink(c.runId))
      else if(before && Date.parse(next.asOf)===Date.parse(before.asOf) &&
          ['domains','rows','share','sha256'].some(k=>next[k]!==before[k]))
        add('web.catalogIntegrity','Bazaar 同一核验时间 '+next.asOf+' 的域名明细发生变化，请检查保存的快照。'+runLink(c.runId))
      else observations.bazaarReference=next
    }
  }else {
    const legacy=legacyCatalog(web,now,prior)
    if(legacy)issues.push(legacy)
  }
  // An old reading, a failed read or a broken clock cannot replace the last
  // good baseline. Keep the drop open even through a missed observation.
  if(report && prior && Date.parse(report.asOf)<Date.parse(prior.asOf)){
    if(!issues.some(i=>i.id==='web.catalogRegression'))
      add('web.catalogRegression','Coinbase 目录的官方时间从 '+prior.asOf+' 回退到 '+report.asOf+'，请核对来源。'+runLink(c?.runId))
  }else if(independentCatalog(c) && report && prior && Date.parse(report.asOf)===Date.parse(prior.asOf) &&
      report.total!==prior.total){
    if(!issues.some(i=>i.id==='web.catalogReportInvalid'))
      add('web.catalogReportInvalid','Coinbase 同一观测时间 '+report.asOf+' 的总数从 '+prior.total+
        ' 变成 '+report.total+'。请检查保存的快照。'+runLink(c.runId))
  }else if(report && prior && report.total*5<=prior.total*4){
    add('web.catalogDrop','Coinbase 官方目录总数从 '+prior.total+' 降到 '+report.total+
      '，降幅达到 20% 或以上。请检查来源。'+runLink(c?.runId))
  }else if(report && !c?.reportProblem && !issues.some(i=>
    ['web.catalogReportInvalid','web.x402Services','web.catalogRegression'].includes(i.id))) {
    observations.bazaarReport=report
  }
  return {issues,observations}
}

export function inspectFeeds(feeds, previous = {}, now = Date.now()) {
  const issues = [], observations = {}
  const add = (id, detail) => issues.push({ id, detail })
  const sourceNames = {
    'web.virtuals':'Virtuals 上线量', 'web.virtualsRegistrations':'Virtuals ACP 注册量',
    'web.virtualsAggregates':'Virtuals ACP 业务汇总', 'web.agentSupply':'MCP 官方目录',
    'source.main':'主数据', 'source.extensions':'扩展数据', 'source.tempo':'Tempo'
  }
  function freshness(id, stamp, hours) {
    const h = age(stamp, now)
    if (!Number.isFinite(h) || h < -1 || h > hours) add(id, `${sourceNames[id] || id.split('.').at(-1)} 最后有效时间 ${stamp || '缺失'}；允许延迟 ${hours} 小时。`)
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
    const src=ext.erc8004Sources
    if(ext.runs?.erc8004Sources?.ok===true){
      try {
        const check=src.reconcile
        if(check.mismatches.length || check.historicalDifferences?.unresolved?.length ||
           check.historicalDifferences?.sourceElysium?.length) throw Error('New difference')
        registryReview(src)
      } catch {
        add('coverage.erc8004History','ERC-8004 出现新的历史差异、回退或缺失。请核对注册主表和来源明细，未自动回填。')
      }
    }
  }
  // Web sources are collected and served on different schedules. The old
  // public file is never evidence of another failed collection.
  const published=feeds.webPublished
  if(Object.hasOwn(feeds,'webPublished') && (!published || published.error))
    add('fetch.webPublished','无法读取公开的 Web 数据快照。')
  else if(published){
    freshness('publish.webSnapshot',published.updatedAt,24)
    if(!validCatalog(published.x402Services))
      add('publish.catalog','公开的 x402 服务目录缺少有效的快照。')
    else if(published.x402CatalogCheck?.reported!==undefined && !reportedCatalog(published))
      add('publish.catalog','公开页面的 Coinbase 目录总数或时间无效。')
  }
  if (feeds.tempo && !feeds.tempo.error) {
    freshness('source.tempo', feeds.tempo.updatedAt, 30)
    if (!dualCoverage(feeds.tempo)) add('coverage.tempo','Tempo 缺少双合约扫描证明，不能将漏采标为零活动。')
    else {
      const c=feeds.tempo.coverage
      freshness('source.tempoHead',new Date(c.headTs*1000).toISOString(),30)
      through('tempo',c.through,utc(now-2*86400000))
      if (data && !data.error && !tempoDays(data.tempoMpp,feeds.tempo,today,[]).length)
        add('publish.tempo','主数据与 Tempo 双合约快照不一致。')
    }
  }
  if (feeds.web && !feeds.web.error) {
    const v = feeds.web.virtuals
    freshness('web.virtuals',v?.launchedAsOf || v?.asOf,54)
    freshness('web.virtualsRegistrations',v?.acpAsOf || v?.asOf,54)
    const archive=expectedArchive(v)
    if(!archive) freshness('web.virtualsAggregates',v?.aggregates?.asOf,72)
    if(v?.aggregateStatus && !usableTotals(v.aggregates))
      add('web.virtualsIntegrity','Virtuals ACP 汇总没有可核验的历史记录。')
    const bazaar=inspectBazaar(feeds.web,previous,now)
    issues.push(...bazaar.issues)
    Object.assign(observations,bazaar.observations)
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
    if(Array.isArray(feeds.web.staleSections)) for(const key of feeds.web.staleSections) {
      if(key==='x402Services')continue
      if (key === 'virtuals' && Array.isArray(v?.staleParts) && v.staleParts.length) {
        const parts = v.staleParts.filter(k => Object.hasOwn(virtualsLabels,k) && !(archive && k==='aggregates'))
        if(archive && v.staleParts.every(part=>part==='aggregates'))continue
        // One failed scan is visible in diagnostics but doesn't need an email.
        // Never delay an expired snapshot, malformed payload or missing value.
        const deferLaunch = parts.includes('launches') && v.launchFailedScans === 1 &&
          v.launchProblem === 'unavailable' && Number.isSafeInteger(v.launchedAgents) &&
          v.launchedAgents > 0 && !issues.some(issue => issue.id==='web.virtuals')
        issues.push({id:'fallback.virtuals', signals:parts, ...(deferLaunch ? {deferLaunch:true} : {}),
          detail:'Virtuals '+parts.map(k=>virtualsLabels[k]).join('、')+' 未刷新。请查看各自的最后有效日期。'})
      } else add('fallback.'+key,key+' 本轮采集失败，仍在使用旧快照。')
    }
    for (const key of webSections) if(key!=='x402Services')
      freshness(`web.${key}`, feeds.web[key]?.asOf, key === 'standardsAdoption' ? 192 : 54)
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

// Feed failures are not evidence of recovery. Preserve previously observed
// issues for the unavailable feed until another inspection can verify them.
export function retainUnobserved(previous, issues) {
  const active = new Set(issues.map(i=>i.id))
  const dependencies = {
    canonical: /^(contract\.|registry\.|activity\.|value\.|drop\.|hold\.|shape\.|gap\.|source\.(?!extensions|tempo)|coverage\.x402|page\.|publish\.)/,
    web: /^(web\.|fallback\.|radar\.|commerce\.|coverage\.inferenceDemand)/,
    webPublished: /^publish\.(webSnapshot|catalog)/,
    extensions: /^(source\.extensions|window\.|coverage\.(acpV2|erc8004Sources|erc8004History))/,
    tempo: /^(source\.tempo(Head)?|coverage\.tempo|publish\.tempo)$/,
    apex: /^publish\.apex\./,
    dashboard: /^publish\.dashboard\./,
  }
  for (const old of previous || []) {
    if (active.has(old.id)) continue
    const blocked = Object.entries(dependencies).some(([feed, ids])=>active.has('fetch.'+feed) && ids.test(old.id))
    if (blocked || (old.id==='registry.coinbaseBase' && active.has('registry.reference')) ||
        (old.id==='registry.payaiSolana' && active.has('registry.payaiVersion'))) issues.push(old)
  }
}

// Keep each diagnostic in /status. A failed refresh and an overdue snapshot
// for the same feed share a mail lifetime, even if one symptom clears first.
// Launches use a different API from the two legacy ACP measurements.
const acpIncident = 'incident.virtualsAcp'
const virtualsKeys = {launches:'web.virtuals', registrations:acpIncident, aggregates:acpIncident}
function mailKeys(id, parts) {
  if (id === 'fallback.virtuals' && Array.isArray(parts)) {
    const keys = parts.filter(k=>Object.hasOwn(virtualsKeys,k)).map(k=>virtualsKeys[k])
    if (keys.length) return [...new Set(keys)]
  }
  if (id === 'web.virtualsRegistrations' || id === 'web.virtualsAggregates') return [acpIncident]
  if (id.startsWith('fallback.')) {
    const key = id.slice('fallback.'.length)
    if (webSections.includes(key)) return ['web.'+key]
  }
  return [id]
}

function mailIncidents(issues,notified=[]) {
  const groups = new Map()
  for (const issue of issues) {
    // Downgrade past duplicate-URL notices as well, even if an old alert
    // was still open at deployment. Keep the evidence in /status.
    if(issue.referenceOnly)continue
    // Deferral is not recovery. An open incident closes on a verified refresh.
    if(issue.id==='fallback.x402Services' && issue.deferCatalog && !notified.includes('web.x402Services'))continue
    for (const id of mailKeys(issue.id, issue.signals)) {
      if (issue.id==='fallback.virtuals' && issue.deferLaunch && id==='web.virtuals') continue
      let entry = issue
      if (issue.id === 'fallback.virtuals' && id !== issue.id) {
        const labels = issue.signals.filter(part => virtualsKeys[part] === id)
          .map(part => virtualsLabels[part])
        entry = {id,detail:'Virtuals '+labels.join('、')+' 未刷新。'}
      } else if (id !== issue.id) entry = {...issue, id}
      const existing = groups.get(id)
      if (!existing) groups.set(id,entry)
      else groups.set(id,{...existing,detail:existing.detail+' '+entry.detail})
    }
  }
  return [...groups.values()]
}

// Migrate previously accepted IDs before looking for recoveries. A pending
// email keeps its original body and retry key until acceptance.
export function reconcileNotices(state, issues, now, priorIssues=state.issues) {
  const active = new Map(mailIncidents(issues,state.notifiedIds).map(i=>[i.id,i]))
  const oldParts = state.notifiedSignals?.['fallback.virtuals'] ??
    issues.find(i=>i.id==='fallback.virtuals')?.signals
  const accepted = [...new Set((state.notifiedIds || []).flatMap(id=>mailKeys(id,oldParts)))]
  // The legacy monitor grouped detail conflicts and missing totals together.
  // Transfer an acknowledgement only for an identical signal AND original run.
  // Never let an old detail notice acknowledge a new official-total outage.
  const legacy=accepted.indexOf('web.x402Services')
  const prior=priorIssues?.find(i=>i.id==='fallback.x402Services' && i.signals?.length)
  if(legacy>=0 && prior && !issues.some(i=>i.id==='fallback.x402Services' && i.signals?.length)){
    for(const [kind,id] of [['identity-change','web.catalogIdentity'],['invalid-format','web.catalogFormat']]){
      if(!prior.signals.includes(kind) || !state.notifiedSignals?.['web.x402Services']?.includes(kind))continue
      const link=runLink(active.get(id)?.sourceRun)
      accepted.splice(legacy,1)
      if(link && prior.detail?.endsWith(link) && !accepted.includes(id))accepted.push(id)
      break
    }
  }
  const closed = accepted.filter(id=>!active.has(id))
  if (closed.length) {
    const at = new Date(now).toISOString()
    state.recentResolutions = [...(state.recentResolutions || []), ...closed.map(id=>({id,at}))].slice(-50)
  }
  state.notifiedIds = accepted.filter(id=>active.has(id))
  const signals = {}
  for (const id of state.notifiedIds) {
    const current = active.get(id).signals
    if (!current) continue
    // Older catalog notices acknowledged a delay without an integrity code.
    // Never mark a newly observed critical condition as already sent.
    // A pre-upgrade page-read alert must not suppress a new, real mismatch.
    let known = state.notifiedSignals?.[id]
    if (!known && id==='page.x402') {
      const previous = priorIssues?.find(i=>i.id===id)
      known = [previous?.detail?.startsWith('x402 页面显示 ') ? 'mismatch' : 'unreadable']
    }
    known ??= id==='web.x402Services' ? ['delay'] : current
    signals[id] = current.filter(s=>known.includes(s))
  }
  state.notifiedSignals = signals
}

export function notificationPlan(state, issues, now, { test = false, daily = false } = {}) {
  if (test) return { kind: 'test', ids: [], subject: '[Agent Economy] 监控测试邮件',
    text: '仅测试投递。新增异常及时通知，持续的服务商活跃度变化每周汇总，恢复情况单独记录。' }
  const maintenance=issues.filter(i=>i.referenceOnly && i.weekly)
  issues = mailIncidents(issues,state.notifiedIds)
  const sent = new Set(state.notifiedIds || [])
  const changed = issues.filter(i=>!sent.has(i.id) ||
    (state.notifiedSignals?.[i.id] && i.signals?.some(s=>!state.notifiedSignals[i.id].includes(s))))
  const today = new Date(now).toISOString().slice(0,10)
  const monday = daily && new Date(now).getUTCDay()===1 && state.lastActivityDigest !== today
  const weekly = monday ? issues.filter(i=>i.id.startsWith('activity.facilitator.') && sent.has(i.id)) : []
  const catalogDigest=monday && maintenance.length>0
  if (!changed.length && !weekly.length && !catalogDigest) return null
  const lines = []
  if (changed.length) lines.push('新增或扩大范围的异常', ...changed.map(i=>'• '+i.detail))
  if (weekly.length) lines.push('本周仍在观察的服务商', ...weekly.map(i=>'• '+i.detail))
  if(catalogDigest)lines.push('维护摘要 · 域名明细已满 72 小时未更新，官方总数仍可用。',...maintenance.map(i=>'• '+i.detail))
  lines.push('运行记录 https://github.com/realdora/agenteconomy/actions')
  return {
    kind: changed.length ? 'alert' : 'weekly',
    ids: issues.map(i=>i.id).sort(),
    signals: Object.fromEntries(issues.filter(i=>i.signals).map(i=>[i.id,i.signals])),
    digest: weekly.length || catalogDigest ? today : undefined,
    subject: '[Agent Economy] '+(changed.length?'数据监控发现异常':catalogDigest?'数据维护周报':'服务商活动周报'),
    text: lines.join('\n\n'),
  }
}
