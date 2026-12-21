// Runs in a fresh job, without Playwright or third-party packages. Never import
// addresses, page/QR content, URLs or mail settings from the browser job.
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {codes,pairs} from './card.mjs'

const reasons={
  missing:'找不到官网收款入口或卡片',
  options:'币种、网络或钱包选项不符合核准清单',
  display:'页面显示的地址与核准地址不同',
  copy:'复制按钮送出的内容与核准地址不同',
  qr:'二维码无法识别，或扫码结果不是核准地址',
  locked:'卡片因安全检查失败被锁定',
  dashboard:'Dashboard 的支持入口或站内弹窗发生变化',
  unavailable:'重试后仍无法核验收款卡片',
  runner:'巡检任务未能完成，暂时无法确认收款信息'
}
export function normalize(value){return value==='ok'||codes.includes(value)?value:'runner-0'}
export async function transition(previous,current,env,send=fetch){
  const code=normalize(current)
  if(code==='ok'||previous===code)return {code,sent:false}
  const [kind,index]=code.split('-')
  const pair=pairs[Number(index)]
  const interrupted=kind==='runner'||kind==='unavailable'
  const subject=interrupted?'[AgentEconomy] 收款巡检未完成，请复核':'[AgentEconomy] 收款信息异常，请立即核对'
  const {ALERT_TO,ALERT_FROM,RESEND_API_KEY,GITHUB_RUN_ID}=env
  if(!ALERT_TO||!ALERT_FROM||!RESEND_API_KEY||!/^\d+$/.test(GITHUB_RUN_ID))throw Error('Missing notification settings')
  const message=[
    reasons[kind],pair,
    interrupted?'两次尝试均未取得完整结果。暂时无法判断收款信息是否有变化。请检查最近一次巡检。':'请暂停使用可疑入口，并对照自己保管的原始收款信息核查最近的发布。',
    '本邮件不会提供收款地址或二维码。',
    'https://github.com/realdora/agenteconomy/actions/runs/'+GITHUB_RUN_ID
  ].filter(Boolean).join('\n')
  const r=await send('https://api.resend.com/emails',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{Authorization:'Bearer '+RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'creator-'+GITHUB_RUN_ID+'-'+code},
    body:JSON.stringify({from:ALERT_FROM,to:[ALERT_TO],subject,text:message})
  })
  if(!r.ok||!(await r.json()).id)throw Error('Notification rejected')
  return {code,sent:true}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const previous=existsSync('previous/code.txt')?readFileSync('previous/code.txt','utf8').trim():''
    const {code,sent}=await transition(previous,process.env.RESULT,process.env)
    writeFileSync('code.txt',code+'\n',{mode:0o600})
    console.log(code,sent?'incident delivered':'no new email needed')
  }catch{console.error('Could not complete notification. Check mail settings and the previous run.');process.exitCode=1}
}
