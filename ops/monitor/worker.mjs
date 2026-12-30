import { DurableObject } from 'cloudflare:workers'
import { buildTarget, clocks, nextCheck, inspectPublication, publicationId, validSHA } from './bazaar-publication.mjs'
import { inspectBazaar, inspectFeeds, inspectEvents, notificationPlan, reconcileNotices, retainUnobserved, monitorHealthy, WORKFLOWS } from './core.mjs'
import { readMini, inspectMini } from './mini.mjs'
import { guardCron, primaryCron, primaryClock, guardEnabled, recover, recoveryIssues, collectionIssues } from './schedule-guard.mjs'
import { receiptRequest } from './dune-receipts.mjs'

const urls = {
  canonical: 'https://raw.githubusercontent.com/realdora/agenteconomy/main/public/data.json',
  apex: 'https://agenteconomy.to/data.json',
  dashboard: 'https://dashboard.agenteconomy.to/data.json',
  tempo: 'https://raw.githubusercontent.com/realdora/agenteconomy/main/public/tempo-data.json',
  extensions: 'https://raw.githubusercontent.com/realdora/agenteconomy/main/public/coverage-extensions.json',
  web: 'https://raw.githubusercontent.com/realdora/agenteconomy/main/public/web-sources.json',
  webPublished: 'https://agenteconomy.to/web-sources.json',
  payaiSupported: 'https://facilitator.payai.network/supported',
  coinbaseRegistry: 'https://raw.githubusercontent.com/Merit-Systems/x402scan/main/packages/external/facilitators/src/facilitators/coinbase.ts',
  x402Page: 'https://agenteconomy.to/stats/x402-daily-transactions',
}
async function collect(fetcher = fetch,webRun,sources=urls) {
  return Object.fromEntries(await Promise.all(Object.entries(sources).map(async ([name, url]) => {
    try {
      const target=name==='web' && Number.isSafeInteger(webRun) ? url+'?run='+webRun : url
      const response = await fetcher(target, { headers: { 'User-Agent': 'AgentEconomyDataMonitor/1.0', 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(12000) })
      if (!response.ok) throw Error(`HTTP ${response.status}`)
      return [name, ['coinbaseRegistry','x402Page'].includes(name) ? { source: await response.text() } : await response.json()]
    } catch (error) { return [name, { error: error.name === 'TimeoutError' ? '请求超时' : error.message }] }
  })))
}
async function sha(value) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))].map(n => n.toString(16).padStart(2, '0')).join('')
}

// One object serializes cron and workflow callbacks, preventing duplicate sends.
const isCatalog=id=>/^web\.catalog|^(web|fallback)\.x402Services$/.test(id)

export class MonitorState extends DurableObject {
  // No public route, cron, relay event or recovery dispatch for this check.
  async alarm() {
    const response=await this.fetch(new Request('https://internal/bazaar-check',{method:'POST'}))
    if(!response.ok)throw Error('Bazaar recheck failed')
  }

  async fetch(request) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const path = new URL(request.url).pathname
      if(path.startsWith('/dune-receipts/')) return receiptRequest(request,this.ctx.storage)
      // Only a scheduled event can reach this internal object. The public
      // router accepts neither this path nor a caller-provided dispatch body.
      if(path==='/schedule-guard'){
        if(request.method==='GET')return Response.json(await this.ctx.storage.get('guard') || null)
        const {scheduledTime}=await request.json()
        const receipts=async()=>{
          const binding=this.env.MONITOR
          const ledger=binding.get(binding.idFromName('dune-execution-receipts-v1'))
          const response=await ledger.fetch(new Request('https://internal/dune-receipts/status',{signal:AbortSignal.timeout(4500)}))
          if(!response.ok)throw Error('Receipt monitor unavailable')
          return response.json()
        }
        return Response.json(await recover({scheduledTime,receipts,env:this.env,storage:this.ctx.storage}))
      }
      const state = await this.ctx.storage.get('state') || {}
      if (path === '/status') return Response.json(state)
      const now = Date.now(), iso = new Date(now).toISOString()
      if (path === '/mini') {
        let payload
        try { payload = await readMini(request, now) } catch { return new Response('Invalid Mini report', {status:400}) }
        if (state.mini && Date.parse(payload.sentAt) <= Date.parse(state.mini.payload.sentAt)) return Response.json({skipped:'duplicate/older report'})
        state.mini = {receivedAt:iso, payload}
        await this.ctx.storage.put('state', state)
        return Response.json({accepted:true, receivedAt:iso}) // No mail or data fetch on heartbeat.
      }
      if (path === '/mini-check') return Response.json({checkedAt:iso, issues:inspectMini(state.mini, now), lastReceivedAt:state.mini?.receivedAt || null})
      const alarm=path==='/bazaar-check'
      if(alarm && !(state.bazaarNext && Date.parse(state.bazaarNext)<=now) && !state.pending)
        return Response.json({skipped:'superseded check'})
      let event = null, catalogOnly=alarm
      if (path === '/event') {
        event = await request.json()
        if (!WORKFLOWS.includes(event.name) || !Number.isSafeInteger(event.id) || !['success', 'failure', 'cancelled', 'timed_out', 'action_required'].includes(event.conclusion)) return new Response('Invalid event', { status: 400 })
        state.events ||= {}
        const previous = state.events[event.name]
        if (previous && previous.id >= event.id) return Response.json({ skipped: 'duplicate/older event' })
        if (event.completedAt && (!Number.isFinite(Date.parse(event.completedAt)) || Date.parse(event.completedAt) > now + 60000)) return new Response('Invalid completion time', { status: 400 })
        event.completedAt ||= iso
        const startedAt=Date.parse(event.startedAt)<=Date.parse(event.completedAt)?event.startedAt:null
        state.events[event.name] = { id:event.id, conclusion:event.conclusion, at:iso, completedAt:event.completedAt,
          ...(startedAt?{startedAt}:{}),...(validSHA(event.headSha)?{headSha:event.headSha}:{}),
          ...(['schedule','workflow_dispatch','workflow_run'].includes(event.trigger)?{trigger:event.trigger}:{}) }
        const checkBuild=event.name==='Update Dashboard' && validSHA(event.headSha)
        // A successful web workflow can include a retained catalog. Inspect
        // the committed scan even when no incident was open before this run.
        const otherIssues=(state.issues??[]).some(i=>!i.referenceOnly && !publicationId(i.id))
        catalogOnly=checkBuild && event.conclusion==='success' && !otherIssues
        if (event.conclusion === 'success' && !checkBuild && event.name!=='Update Web Sources' && !otherIssues && !state.pending) {
          await this.ctx.storage.put('state', state)
          return Response.json({ skipped: 'healthy success' })
        }
      }
      const test = path === '/test'
      const priorIssues=state.issues || []
      let issues = [...priorIssues], observations = state.observations || {}
      if (!test) {
        const target=buildTarget(event,state.bazaarPublication)
        const due=Date.parse(state.bazaarClock?.officialDue)<=now
        const checkPages=target && (target!==state.bazaarPublication ||
          Date.parse(target.recheckAt)<=now || (!alarm && Object.keys(target.pending).length>0))
        const sources=catalogOnly?(due?{web:urls.web}:{}):urls
        const reads=collect(fetch,event?.name==='Update Web Sources'?event.id:undefined,sources)
        const publication=checkPages?inspectPublication(target,now,
          {webFeed:catalogOnly?undefined:reads.then(feeds=>feeds.webPublished)}):null
        const feeds=await reads
        if(catalogOnly){
          // Do not re-evaluate or clear other feeds on a Bazaar deadline.
          if(due && feeds.web && !feeds.web.error) {
            const result=inspectBazaar(feeds.web,observations,now)
            issues=issues.filter(i=>!isCatalog(i.id)).concat(result.issues)
            Object.assign(observations,result.observations)
          }else if(due && !issues.some(i=>i.id==='web.x402Services')){
            issues.push({id:'web.x402Services',detail:'Coinbase 官方总数已满 24 小时未确认，无法读取最新 Web 记录。'})
          }
        }else{
          const inspected=inspectFeeds(feeds,observations,now)
          issues=inspected.issues; observations=inspected.observations
          issues.push(...inspectEvents(state.events, now))
        }
        state.bazaarClock=clocks(state.events,feeds.web,state.bazaarClock,now)
        if(publication){
          const result=await publication
          state.bazaarPublication=result.publication
          issues=issues.filter(i=>!publicationId(i.id)).concat(result.issues)
        }else if(!catalogOnly){
          issues.push(...(state.issues??[]).filter(i=>publicationId(i.id)))
        }
        const wake=nextCheck(state,now)
        state.bazaarNext=wake?new Date(wake).toISOString():null
        if(wake && this.ctx.storage.setAlarm)await this.ctx.storage.setAlarm(wake)
        if(!catalogOnly && guardEnabled(this.env)){
          if(path==='/daily'){
            state.recovery=await guardStub(this.env).fetch(new Request('https://internal/schedule-guard'))
              .then(r=>r.ok?r.json():null).catch(()=>null)
            issues.push(...recoveryIssues(state.recovery,now,this.env.DUNE_RECOVERY))
          }else issues.push(...(state.issues||[]).filter(i=>i.id.startsWith('recovery.') &&
            !['recovery.unconfirmed','recovery.incomplete'].includes(i.id)))
          if(this.env.DUNE_RECOVERY==='primary'){
            issues.push(...collectionIssues(state.recovery,state.events?.['Update Dune Data'],feeds.canonical,now))
          }
        }
        if (!catalogOnly && this.env.MINI_MONITOR_ENABLED === 'true') {
          issues.push(...(path === '/daily' ? inspectMini(state.mini, now) : (state.issues || []).filter(i => i.id.startsWith('mini.'))))
        }
        if(!catalogOnly)retainUnobserved(state.issues, issues)
        issues = [...new Map(issues.map(i => [i.id, i])).values()]
        if(!catalogOnly)state.lastCheckedAt = iso
        state.monitorVersion = '2026-12-12-quality-v4'
        state.notificationPolicy = '2026-12-30-bazaar-independent'
        if (path === '/daily') state.lastDailyAt = iso
        state.issues = issues; state.observations = observations
      }
      if (!test && !state.pending) reconcileNotices(state, issues, now, priorIssues)
      let plan = notificationPlan(state, issues, now, { test, daily:path==='/daily' })
      // Save pending payload before sending. Same key/body can be retried after
      // an ambiguous network failure without duplicate delivery (24h window).
      if (state.pending && now - Date.parse(state.pending.at) < 86400000) plan = state.pending.plan
      else if (state.pending) {
        state.deliveryError = '上一次发信结果超过 24 小时仍不明确，需要人工核对后解除，避免重复投递。'
        await this.ctx.storage.put('state', state)
        return Response.json({ error: 'Ambiguous mail delivery requires review' }, { status: 503 })
      }
      if (plan && this.env.EMAIL_ENABLED === 'true') {
        if (!this.env.RESEND_API_KEY || !this.env.ALERT_TO || !this.env.ALERT_FROM) return new Response('Mail configuration incomplete', { status: 503 })
        state.pending ||= { at: iso, plan, key: `ae-${await sha(JSON.stringify([plan.kind, plan.ids, iso]))}` }
        await this.ctx.storage.put('state', state)
        try {
          const r = await fetch('https://api.resend.com/emails', {
            method: 'POST', signal: AbortSignal.timeout(10000),
            headers: { Authorization: `Bearer ${this.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': state.pending.key },
            body: JSON.stringify({ from: this.env.ALERT_FROM, to: [this.env.ALERT_TO], subject: plan.subject, text: plan.text }),
          })
          if (!r.ok) throw Error(`Email provider HTTP ${r.status}`)
          const sent = await r.json()
          if (!sent.id) throw Error('Email provider did not return message ID')
          state.lastMail = { id: sent.id, at: iso, kind: plan.kind, status: 'provider-accepted' }
          if (plan.kind !== 'test') {
            state.notifiedIds = plan.ids
            state.notifiedSignals = plan.signals || {}
            if (plan.digest) state.lastActivityDigest = plan.digest
            state.lastSentAt = iso
          }
          delete state.pending; delete state.deliveryError
        } catch (error) { state.deliveryError = error.message }
      }
      await this.ctx.storage.put('state', state)
      return Response.json({ checkedAt: state.lastCheckedAt, issues, mail: state.lastMail, deliveryError: state.deliveryError, emailEnabled: this.env.EMAIL_ENABLED === 'true' }, { status: state.deliveryError ? 503 : 200 })
    })
  }
}

const stub = env => env.MONITOR.get(env.MONITOR.idFromName('daily-data-monitor-v1'))
const guardStub=env=>env.MONITOR.get(env.MONITOR.idFromName('dune-schedule-guard-v1'))
export default {
  async scheduled(event, env, ctx) {
    if(event.cron===guardCron || event.cron===primaryCron){
      const selected=primaryClock(env)?primaryCron:guardCron
      if(guardEnabled(env) && event.cron===selected)ctx.waitUntil(guardStub(env).fetch(new Request('https://internal/schedule-guard',{
        method:'POST',body:JSON.stringify({scheduledTime:event.scheduledTime})
      })).then(r=>{if(!r.ok)throw Error('Schedule guard failed')}))
      return
    }
    if(event.cron!=='17 7 * * *')return
    ctx.waitUntil(stub(env).fetch(new Request('https://internal/daily', { method: 'POST' })).then(async r => {
      if (!r.ok) throw Error(`Daily monitor failed: HTTP ${r.status}`)
    }))
  },
  async fetch(request, env) {
    const path = new URL(request.url).pathname
    if (path === '/mini') {
      if (!env.MINI_MONITOR_TOKEN || request.headers.get('Authorization') !== `Bearer ${env.MINI_MONITOR_TOKEN}`) return new Response('Unauthorized', {status:401})
      if (request.method !== 'POST') return new Response('Method not allowed', {status:405})
      return stub(env).fetch(request)
    }
    if (path === '/health' && request.method === 'GET') {
      const state = await (await stub(env).fetch(new Request('https://internal/status'))).json()
      const healthy = monitorHealthy(state, Date.now(), env.EMAIL_ENABLED === 'true')
      return Response.json({ lastDailyAt: state.lastDailyAt || null, emailEnabled: env.EMAIL_ENABLED === 'true', deliveryProblem: Boolean(state.deliveryError), ok: healthy }, { status: healthy ? 200 : 503 })
    }
    if (!env.MONITOR_TOKEN || request.headers.get('Authorization') !== `Bearer ${env.MONITOR_TOKEN}`) return new Response('Unauthorized', { status: 401 })
    if(path.startsWith('/dune-receipts/')) {
      if(!['claim','execution','settle','status'].some(p=>path==='/dune-receipts/'+p))return new Response('Not found',{status:404})
      if(request.method!==(path.endsWith('/status')?'GET':'POST'))return new Response('Method not allowed',{status:405})
      return env.MONITOR.get(env.MONITOR.idFromName('dune-execution-receipts-v1')).fetch(request)
    }
    if (!['/status', '/daily', '/event', '/test', '/mini-check'].includes(path)) return new Response('Not found', { status: 404 })
    if (request.method !== (['/status','/mini-check'].includes(path) ? 'GET' : 'POST')) return new Response('Method not allowed', { status: 405 })
    return stub(env).fetch(request)
  },
}
