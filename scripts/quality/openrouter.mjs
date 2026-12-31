import {validDay,validCount} from '../dune/x402-contract.mjs'
import {addDays} from '../coverage/lib.mjs'

// Per https://openrouter.ai/docs/cookbook/administration/data-api
// Each model variant has its own permaslug. "other" is optional when no tail exists.
export function rankings(payload){
  const rows=Array.isArray(payload?.data)?payload.data:payload?.rows
  if(!Array.isArray(rows)||!rows.length)throw Error('Empty OpenRouter rankings')
  const groups=new Map()
  for(const row of rows){
    const value=row?.date??row?.day
    const date=typeof value==='string' && /^\d{4}-\d{2}-\d{2}T00:00:00(?:\.0+)?(?:Z|\+00:00)$/.test(value)
      ? value.slice(0,10) : value
    const model=row?.model_permaslug
    const raw=row?.total_tokens??row?.tokens??row?.token_count
    if(!validDay(date)||typeof model!=='string'||!model.trim()||model!==model.trim()||
       !['string','number'].includes(typeof raw)||!/^\d+$/.test(String(raw))||!validCount(Number(raw)))
      throw Error('Invalid OpenRouter model, day or token count')
    if(!groups.has(date))groups.set(date,new Map())
    if(groups.get(date).has(model))throw Error('Duplicate OpenRouter '+(model==='other'?'other':'model')+' on '+date)
    groups.get(date).set(model,Number(raw))
  }
  let totalTokens=0
  const days=[], tailMissing=[]
  for(const date of [...groups.keys()].sort()){
    if(days.length && addDays(days.at(-1).date,1)!==date)throw Error('Incomplete OpenRouter series')
    const models=groups.get(date)
    const hasTail=models.has('other')
    const named=models.size-Number(hasTail)
    if(!named||named>50||hasTail&&named!==50)throw Error('Incomplete OpenRouter model ranking on '+date)
    if(!hasTail)tailMissing.push(date)
    const tokens=[...models.values()].reduce((s,n)=>s+n,0)
    totalTokens+=tokens
    if(!tokens||!validCount(totalTokens))throw Error('Invalid OpenRouter aggregate')
    days.push({date,tokens})
  }
  return {days,totalTokens,tailMissing}
}
