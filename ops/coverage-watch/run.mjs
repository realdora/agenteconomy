import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {registries} from './scope.mjs'
import {advance,checkHistory,matrix,seed,targets} from './history.mjs'

const limit=2*1024*1024
export async function collect(target,get=fetch){
  const {project,url}=target
  if(!targets.some(t=>t.project===project&&t.url===url))throw Error('Target not allowed')
  const result={project,url,http:0}
  try{
    const response=await get(url,{redirect:'manual',signal:AbortSignal.timeout(13000),
      headers:{accept:'application/json','user-agent':'AgentEconomy-Coverage/1.0 (+https://agenteconomy.to/methodology)'}})
    result.http=response.status
    if(response.status!==200||Number(response.headers.get('content-length'))>limit){
      await response.body?.cancel()
      const code=result.http
      const problem=code===200?'too-large':code>=300&&code<400?'redirect':
        [401,403].includes(code)?'access-required':[404,410].includes(code)?'path-unavailable':
        code===429?'rate-limit':code>=500?'upstream-error':'http-error'
      return {...result,problem}
    }
    const chunks=[]
    let size=0
    for await(const bytes of response.body){
      size+=bytes.length
      if(size>limit)return {...result,problem:'too-large'}
      chunks.push(bytes)
    }
    const data=JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if(!Array.isArray(data?.kinds)||!data.kinds.length||data.error||
      data.kinds.some(k=>!k || typeof k.network!=='string'))return {...result,problem:'invalid-schema'}
    const payers=data.kinds.filter(k=>k.extra?.feePayer!=null).map(k=>[k.network,k.extra.feePayer])
    const facilitators=data.kinds.filter(k=>k.extra?.facilitatorAddress!=null)
      .map(k=>[k.network,k.extra.facilitatorAddress])
    return {...result,signers:data.signers??{},payers,facilitators}
  }catch(error){
    const code=String(error.cause?.code??error.code??'')
    const problem=error instanceof SyntaxError?'invalid-json':
      /ENOTFOUND|EAI_AGAIN/.test(code)?'dns':/CERT|TLS|SSL/.test(code)?'tls':
      /TIMEOUT|ETIMEDOUT/.test(code)||error.name==='TimeoutError'?'timeout':'connection'
    return {...result,problem}
  }
}

export function report(state,tables){
  const rows=matrix(state,tables)
  const observed=rows.filter(r=>r.observed)
  const declared=observed.filter(r=>r.role==='facilitatorAddress')
  const candidates=observed.filter(r=>r.scope==='mainnet' && r.role!=='facilitatorAddress' &&
    Object.values(r.membership).some(m=>m.status!=='listed'))
  const status=Object.fromEntries(['observed','partial','no-disclosures','unavailable','invalid']
    .map(v=>[v,state.sources.filter(s=>s.status===v).length]))
  const lines=[
    '# x402 address review · '+state.observed,
    'Observation only. No transaction counts, registry changes or activation dates are inferred.',
    '',
    '## Endpoint health',
    state.sources.length+' URLs · '+status.observed+' with valid disclosures · '+status.partial+' partial · '+
      status['no-disclosures']+' without addresses · '+status.invalid+' invalid · '+status.unavailable+' unreachable, redirected or denied.',
    '',
    ...state.sources.filter(s=>s.problem).map(s=>'- '+s.project+' · '+s.problem+' · '+(s.http||'no HTTP response')),
    '',
    '## Other advertised addresses',
    'A facilitator address alone cannot establish the signer or fee payer. These declarations are excluded from the missing signer count.',
    ...declared.map(r=>'- '+r.project+' · '+r.network+' · '+r.address.slice(0,10)+'…'),
    '',
    '## Changes since the previous observation',
    state.changes.length+' source records changed, including wildcard and test networks. A missing address needs review.',
    ...state.changes.map(c=>'- '+[c.project,c.change,c.role,c.network,c.address.slice(0,10)+'…'].join(' · ')),
    '',
    '## Standing mainnet review',
    candidates.length+' project / chain / address / role combinations need review. '+observed.filter(r=>r.scope==='unspecified').length+
      ' wildcard records are separate. See matrix.json for other networks, aliases and prior observations.',
    '',
    '| Project | Chain | Role | Address | Daily | Cumulative | Chains |',
    '|---|---|---|---|---|---|---|',
    ...candidates.map(r=>'| '+[r.project,r.chain,r.role,r.address.slice(0,10)+'…',
      ...Object.values(r.membership).map(m=>m.status)].join(' | ')+' |'),
    '',
    '## Registry definitions',
    ...Object.entries(tables).map(([k,t])=>'- '+k+' · '+t.query+' · '+t.version+' · frozen through '+t.frozenThrough),
    '',
    '## Source health changes',
    ...state.sources.filter(s=>s.previousStatus!==s.status)
      .map(s=>'- '+new URL(s.url).hostname+' · '+s.previousStatus+' → '+s.status+' (HTTP '+(s.http||'unavailable')+')')
  ]
  return {rows,status,candidates,summary:lines.join('\n')+'\n'}
}

async function main(){
  const [dir,priorPath]=process.argv.slice(2)
  if(!dir)throw Error('Specify an isolated output directory')
  const tables=registries()
  const prior=priorPath?JSON.parse(readFileSync(priorPath,'utf8')):seed()
  checkHistory(prior)
  const results=[]
  for(let i=0;i<targets.length;i+=4)results.push(...await Promise.all(targets.slice(i,i+4).map(t=>collect(t))))
  const current=advance(prior,{observed:new Date().toISOString(),endpoints:results})
  const {rows,candidates,status,summary}=report(current,tables)
  mkdirSync(dir,{recursive:true})
  const save=(file,data)=>writeFileSync(join(dir,file),JSON.stringify(data,null,2)+'\n')
  save('history.json',current)
  save('matrix.json',{observed:current.observed,previous:prior.observed,status,tables,rows})
  writeFileSync(join(dir,'summary.md'),summary)
  console.log(status,'mainnet reviews',candidates.length,'changes',current.changes.length)
  if(!status.observed&&!status.partial)throw Error('No usable disclosures. Check runner connectivity.')
}
if(import.meta.main)await main()
