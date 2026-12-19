import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

export function message(plan,draft,png) {
  const {month,revision,preview}=plan
  if(month!==draft.month || revision!==draft.revision || plan.commit!==draft.sourceCommit || !draft.editorialReviewRequired)
    throw Error('Review does not match the requested edition')
  if(draft.insight && (!png || png.length>500000 || png.toString('hex',0,8)!=='89504e470d0a1a0a' ||
    png.readUInt32BE(16)!==1200 || png.readUInt32BE(20)!==630))throw Error('Missing or invalid share image')
  const source=draft.candidate
  if(source && (new URL(source.url).protocol!=='https:' || !source.date.startsWith(month+'-'))) throw Error('Invalid disclosure')
  const subject='[AgentEconomy] '+month+' 月报分享卡 · '+(preview?'预览验收':'请确认')+' · 第 '+revision+' 版'
  const text=[
    preview?'这是一封预览测试邮件。附件为已确认的样稿，尚未正式上线。':'请核对分享图、数据口径和英文文案。',
    draft.insight?'Insight\n'+draft.insight:'本期两项指标缺少完整可比数据，已暂停生成趋势句和图片，请人工复核。',
    source?[(draft.included?'本月亮点':'候选亮点，暂未排入卡片')+' · '+source.company+' · '+source.date,
      source.fact,source.limit,source.url].join('\n'):'本月没有合适的新披露。保留两个固定指标，不补入重复的支付数据。',
    draft.post && '建议发帖文案\n'+draft.post+'\nhttps://agenteconomy.to/reports/'+month,
    draft.post && draft.post.length+24>280 && '文案偏长，发帖前请精简。',
    draft.alternatives.length && '其他候选\n'+draft.alternatives.join('\n'),
    preview?'请在 Codex 里确认是否正式上线，本次邮件无需回复。':
      '请在 Codex 里回复「确认 '+month+' 第 '+revision+' 版」或写下修改意见。邮件不会自动批准或发布内容。',
  ].filter(Boolean).join('\n\n')
  const attachments=draft.insight?[{filename:'agenteconomy-'+month+'-r'+revision+'.png',content:png.toString('base64')}]:[]
  return {subject,text,...(attachments.length?{attachments}:{})}
}

export async function send(plan,mail,env,request=fetch) {
  const {ALERT_TO,ALERT_FROM,RESEND_API_KEY}=env
  if(!ALERT_FROM||!RESEND_API_KEY||!ALERT_TO||/[\r\n,;]/.test(ALERT_TO))throw Error('Missing or invalid sender configuration')
  const r=await request('https://api.resend.com/emails',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
    headers:{Authorization:'Bearer '+RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':plan.key},
    body:JSON.stringify({...mail,from:ALERT_FROM,to:[ALERT_TO]})
  })
  if(!r.ok||!(await r.json()).id)throw Error('Email acceptance not confirmed. Inspect delivery before retrying. HTTP '+r.status)
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const plan=JSON.parse(readFileSync('plan.json'))
  const draft=JSON.parse(readFileSync('review/review.json'))
  const mail=message(plan,draft,draft.insight?readFileSync('review/card.png'):null)
  if(process.argv[2]==='--check')console.log('Verified edition and matched draft. PNG attachments: '+(mail.attachments?.length||0))
  else if(process.argv[2]==='--send'){
    await send(plan,mail,process.env)
    console.log('Resend accepted one '+(plan.preview?'preview':'monthly')+' review message')
  }else throw Error('Choose --check or --send')
}
