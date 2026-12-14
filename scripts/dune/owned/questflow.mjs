// An offline candidate. Never edit a frozen registry or the active query contract.
import {dailyMembership} from './registry-lib.mjs'

export const quest='0x4a288fa07fc40f701e4fd2620f0a14338e12a4d7'
const prior='2026-12-13-daily-v3.1-celo'
export const version='2026-12-14-daily-v3.2-questflow'

export function correctQuestflow(daily) {
  const address=quest
  const members=dailyMembership(daily)
  const target=members.filter(r=>r.address===address && ['polgyon','polygon'].includes(r.chain))
  if(target.length!==1 || target[0].chain!=='polgyon' || target[0].project!=='Questflow' ||
    target[0].added || daily.split('polgyon').length!==2 ||
    daily.split(prior).length!==3 || !daily.includes("'"+prior+"' AS daily_version"))
    throw Error('Review Questflow registry inputs before regenerating the candidate')
  const result=daily.replace('polgyon','polygon')
  const expected=members.map(row=>row.address===address && row.chain==='polgyon' ? {...row,chain:'polygon'} : row)
  if(JSON.stringify(dailyMembership(result))!==JSON.stringify(expected))
    throw Error('Unexpected change to daily membership')
  return result
}

// The pinned before/after diff is a control for tests only. Use preview-scope
// for prospective changes. It pins all three queries to one activation date.
export function questflowCandidate(daily,cumulative) {
  if(!cumulative.toLowerCase().includes("('questflow', "+quest+", 'polygon')"))
    throw Error('Review Questflow registry inputs before regenerating the candidate')
  return correctQuestflow(daily).replaceAll(prior,version)
}
