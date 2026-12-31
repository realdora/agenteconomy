import { x402ContractIssues, validDay, validCount } from '../../scripts/dune/x402-contract.mjs'
import {payaiDaily,payaiScopeMismatch} from '../../scripts/dune/payai-coverage.mjs'
const DAY = 86400000
export function currentCoinbaseBaseAddresses(source) {
  const section = source?.split('[Network.BASE]: [')[1]?.split('[Network.SOLANA]')[0]
  if (!section) throw Error('Reference registry layout changed')
  const addresses = [...section.matchAll(/\{\s*address:\s*['"](0x[a-fA-F0-9]{40})['"]\s*,([\s\S]*?)\}/g)]
    .filter(m => !m[2].includes('deprecated: true')).map(m => m[1].toLowerCase())
  if (!addresses.length) throw Error('Reference registry returned no active addresses')
  return [...new Set(addresses)]
}
export function completeX402Days(data, now) {
  const stamp = Date.parse(data?.meta?.queries?.x402Daily?.executedAt)
  if (!Number.isFinite(stamp) || !Array.isArray(data?.x402?.daily)) return []
  const cutoff = new Date(Math.min(now,stamp)).toISOString().slice(0,10)
  return data.x402.daily.filter(r=>r && validDay(r.day) && validCount(r.txs) && r.day < cutoff).sort((a,b)=>a.day.localeCompare(b.day))
}
export function inspectX402Coverage(data, reference, previous = {}, now = Date.now()) {
  const issues = x402ContractIssues(data), observations = {}, coverage = data?.x402?.coverage
  if (validDay(coverage?.reviewedAt) && now-Date.parse(coverage.reviewedAt)>30*DAY) issues.push({id:'registry.reviewDue',detail:'x402 覆盖名单超过30天未复核。自动对照限于 Coinbase Base 和 PayAI Solana 主网手续费地址。其余服务商和链仍需复核。'})
  try {
    if (reference?.error || !reference?.source) throw Error(reference?.error || 'Reference unavailable')
    const known = new Set((Array.isArray(coverage?.coinbaseBaseAddresses) ? coverage.coinbaseBaseAddresses : []).filter(a=>typeof a==='string').map(a=>a.toLowerCase()))
    const missing = currentCoinbaseBaseAddresses(reference.source).filter(a => !known.has(a))
    if (missing.length) issues.push({ id: 'registry.coinbaseBase', signals:missing, detail: `Coinbase Base 参考名单出现 ${missing.length} 个未覆盖地址，需核验后更新；不会自动加入统计或执行付费查询。` })
  } catch (e) { issues.push({ id: 'registry.reference', detail: `无法核对 Coinbase Base 地址覆盖：${e.message}。` }) }
  const daily = completeX402Days(data,now), tail = daily.slice(-9), latest = daily.at(-1)?.day
  // Freeze the pre-incident baseline. A prolonged outage must not become the
  // new normal simply because low days rolled into the moving average.
  let drop = previous['x402.activityDrop'] || null
  if (!drop && tail.length===9 && tail.every((r,i)=>!i || Date.parse(r.day)-Date.parse(tail[i-1].day)===DAY)) {
    const baseline = tail.slice(0,7).reduce((s,r)=>s+r.txs,0)/7
    if (baseline>=1000 && tail.slice(-2).every(r=>r.txs<baseline*.2)) drop={baseline, since:tail.at(-2).day}
  }
  if (drop && daily.length>=2 && !issues.some(i=>i.id.startsWith('contract.'))) {
    const last = daily.slice(-2)
    if (Date.parse(last[1].day)-Date.parse(last[0].day)===DAY && last[0].day>drop.since && last.every(r=>r.txs>=drop.baseline*.5)) drop=null
  }
  if (drop) issues.push({id:'activity.x402Drop',detail:`x402 自 ${drop.since} 起骤降，事发前7日均值 ${Math.round(drop.baseline)} 笔；尚未连续两个完整日恢复到该基准的50%。需区分真实活动变化与覆盖缺口。`})
  observations['x402.activityDrop']=drop
  const alerts = Object.assign(Object.create(null),previous['x402.facilitatorAlerts'])
  if (latest && !issues.some(i=>i.id.startsWith('contract.'))) {
    // Migrate only the verified one-day spike. Other incidents (including
    // Polygon) stay latched until measured recovery, even on a quiet week.
    if (alerts.pieverse?.day==='2026-11-18' && alerts.pieverse.count===5511) delete alerts.pieverse
    const byDay = new Map()
    for (const row of data.x402.recentFacilitators) {
      if (!byDay.has(row.day)) byDay.set(row.day,new Map())
      byDay.get(row.day).set(row.project,row.txs)
    }
    const last = byDay.get(latest)
    if (last) {
      for (const [name,alert] of Object.entries(alerts)) {
        if ((last.get(name)||0)>=alert.count*.5) delete alerts[name]
      }
      observations['x402.facilitatorDay'] = {day:latest,counts:Object.fromEntries(last)}
    }
    // The rolling feed has five reconciled days. Missing breakdowns are
    // unknown. A single spike or a single slow day cannot trigger an incident.
    const days = daily.slice(-5)
    if (days.length===5 && days.every(r=>byDay.has(r.day))) {
      const maps = days.map(r=>byDay.get(r.day))
      const names = new Set(maps.slice(0,3).flatMap(m=>[...m.keys()]))
      for (const name of names) {
        const values = maps.map(m=>m.get(name)||0)
        const median = values.slice(0,3).sort((a,b)=>a-b)[1]
        if (median>=1000 && values.slice(3).every(n=>n<median*.1) && !Object.hasOwn(alerts,name))
          alerts[name] = {day:days[2].day,count:median,median:true}
      }
    }
  }
  for (const [name,alert] of Object.entries(alerts)) {
    const reference=alert.median?'截至 '+alert.day+' 的三日中位数':alert.day+' 的记录'
    issues.push({id:'activity.facilitator.'+name,detail:name+' 的活动仍低于参考值的一半。'+reference+'为 '+alert.count+' 笔，请核对服务商活动和地址。'})
  }
  observations['x402.facilitatorAlerts']=alerts
  return {issues,observations}
}

// Read the rendered Stats fields, never an English sentence, chart or JSON-LD.
const dailyPage = 'https://agenteconomy.to/stats/x402-daily-transactions'
function reading(count, day) {
  count = count?.trim()
  day = day?.trim()
  if (!validDay(day) || !/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(count)) return null
  const txs = Number(count.replaceAll(',', ''))
  return validCount(txs) ? {day,txs} : null
}
function dailyReadings(source) {
  const html = source.replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'')
    .replace(/<!--[\s\S]*?-->/g,'')
  const canonical = html.match(/<link\b[^>]*\srel=["']canonical["'][^>]*>/i)?.[0]
  if (canonical?.match(/\shref=["']([^"']+)["']/i)?.[1] !== dailyPage) return null
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]
  if (!main) return null
  const leads = [...main.matchAll(/<div\b[^>]*\sclass=["']([^"']*)["'][^>]*>/gi)]
    .filter(m=>m[1].split(/\s+/).includes('stat-lead'))
  const answers = [...main.matchAll(/<p\b[^>]*\sclass=["']([^"']*)["'][^>]*>([\s\S]*?)<\/p>/gi)]
    .filter(m=>m[1].split(/\s+/).includes('stat-answer'))
  if (leads.length!==1 || answers.length!==1) return null
  const box = main.slice(leads[0].index, leads[0].index+1200)
  const row = box.match(/^<div\b[^>]*>\s*<div\b[^>]*>[^<]+<\/div>\s*<strong\b[^>]*>([^<]+)<\/strong>\s*<small\b[^>]*>([^<]+)<\/small>\s*<\/div>/i)
  const hidden = /\s(?:hidden\b|aria-hidden=["']true["']|style=["'][^"']*(?:display\s*:\s*none|visibility\s*:\s*hidden))/i
  if (!row || hidden.test(row[0]) || hidden.test(answers[0][0])) return null
  const lead = reading(row[1],row[2])
  // Stats puts the daily figure first, before the seven-day total. Read the
  // first standalone count and ISO day independently, in either order. The
  // 402 in x402 and digits in a date must never be treated as counts.
  const text = answers[0][2].replace(/<[^>]+>/g,' ').replace(/&nbsp;/gi,' ')
  const date = /\b\d{4}-\d{2}-\d{2}\b/g
  const day = text.match(date)?.[0]
  const count = text.replace(date,' ').match(/(?:^|[\s(])(\d+(?:,\d+)*)(?=\s|$|[),;.!?](?:\s|$))/)?.[1]
  const stated = reading(count,day)
  return {lead,stated}
}

// Keep the two-hour cache grace after a source refresh.
export function inspectX402Page(data, page, now=Date.now()) {
  const stamp=Date.parse(data?.meta?.queries?.x402Daily?.executedAt)
  if(!Number.isFinite(stamp) || now-stamp<2*3600000) return []
  const latest=completeX402Days(data,now).at(-1)
  if(!latest) return []
  const alert=(signal,detail)=>[{id:'page.x402',signals:[signal],detail:detail+' '+dailyPage}]
  if(page?.error || typeof page?.source!=='string') return alert('unreadable','无法读取 x402 日指标页面，暂不能核对展示。')
  const values = dailyReadings(page.source)
  if(!values) return alert('unreadable','无法定位 x402 日指标页面的主数字和摘要，请检查页面结构。')
  for(const [section,value] of [['主数字',values.lead],['摘要',values.stated]]){
    if(value && (value.day!==latest.day || value.txs!==latest.txs)){
      return alert('mismatch',`x402 页面${section}显示 ${value.day} 的 ${value.txs} 条，应为 ${latest.day} 的 ${latest.txs} 条，已超过两小时缓存宽限。`)
    }
  }
  if(!values.lead || !values.stated) return alert('unreadable','无法核对 x402 页面上的完整日日期和数量，请检查主数字和摘要。')
  return []
}

// These are the reviewed Solana fee payers in each pinned daily SQL version.
// A regression test compares membership against the actual generated joins.
const solanaMainnet = new Set(['solana','solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp'])
const keyAlphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
function solanaKey(value) {
  if (typeof value !== 'string' || value.length < 32 || value.length > 44) return false
  let n = 0n
  for (const c of value) {
    const digit = keyAlphabet.indexOf(c)
    if (digit < 0) return false
    n = n * 58n + BigInt(digit)
  }
  return value.match(/^1*/)[0].length + (n ? Math.ceil(n.toString(2).length / 8) : 0) === 32
}
export function mainnetPayaiPayers(reference) {
  if (reference?.error || !Array.isArray(reference?.kinds)) return null
  const mainnet = reference.kinds.filter(k=>solanaMainnet.has(k?.network))
  const keys = mainnet.map(k=>k.extra?.feePayer)
  if (!keys.length || !keys.every(solanaKey)) return null
  return [...new Set(keys)].sort()
}
export function inspectPayaiSolana(data, reference, previous) {
  const issues = []
  if (payaiScopeMismatch(data)) issues.push({id:'registry.payaiScope',detail:'PayAI Solana 的日表、累计与分链查询版本或覆盖声明不一致。'})
  const payers = mainnetPayaiPayers(reference)
  const version = data?.x402?.dailyCoverage?.registryVersion ?? data?.x402?.coverage?.registryVersion
  const known = payaiDaily.get(version)
  if (!payers) issues.push({id:'registry.payaiReference',detail:'无法读取 PayAI 的 Solana 主网手续费地址。请检查官方入口和返回字段。'})
  if (!known) issues.push({id:'registry.payaiVersion',detail:'当前日表版本未绑定 PayAI Solana 地址清单，请复核 SQL。'})
  // A transient reference outage must not clear an open coverage gap.
  const check = payers ?? (Array.isArray(previous) ? previous.filter(solanaKey) : [])
  const missing = known && check.filter(key=>!known.includes(key))
  if (missing?.length) {
    const labels = missing.slice(0,3).map(k=>k.slice(0,5)+'…'+k.slice(-5)).join('、')
    issues.push({id:'registry.payaiSolana',signals:missing,detail:`PayAI ${payers?'当前':'上次有效'}清单有 ${missing.length} 个 Solana 主网手续费地址未纳入日表（${labels}）。请核对签名、转账行与历史覆盖。`})
  }
  return {issues,payers}
}
