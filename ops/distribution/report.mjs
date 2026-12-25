// Local, private report. No collection writes, UI traffic, email or scheduled jobs.
import {readFile} from 'node:fs/promises'
import {createSign} from 'node:crypto'
import {pathToFileURL} from 'node:url'

const property='https://analyticsdata.googleapis.com/v1beta/properties/538439981'
const fields=['action','ae_content','ae_channel']
const events=['chart_embed','chart_snapshot','citation_copy','report_share']
const channels=['live_embed','fixed_embed','snapshot_link','snapshot_native','copy','post','x','linkedin','native']
const actions=['copy_live','copy_fixed','copy_link','copy_post','copy_citation','copy_image','download_svg','download_png','download','native','native_file','x_intent','linkedin_intent']
const list=(fieldName,values)=>({filter:{fieldName,inListFilter:{values}}})
const domain=list('hostName',['agenteconomy.to','dashboard.agenteconomy.to'])
const field=name=>'customEvent:'+name

// Reporting only. These device patterns observed in December 2026 can include people.
const and=(...expressions)=>({andGroup:{expressions}})
const observedDevices={orGroup:{expressions:[
  and(list('operatingSystem',['Windows']),list('browser',['Chrome']),
    list('browserVersion',['146.0.7680.177','152.0.7977.13'])),
  and(list('operatingSystem',['Linux']),list('screenResolution',['1280x1280'])),
]}}
const deliberate=[...events,'open_dashboard','chart_interaction','data_access_click','click','ai_connect']
const directGroups=[
  ['原始总量',[]],
  ['疑似自动化',[observedDevices]],
  ['其余访问',[{notExpression:observedDevices}]],
]

async function usDirect({startDate,endDate},ga,notices){
  const base=[domain,list('countryId',['US']),list('sessionSource',['(direct)']),list('sessionMedium',['(none)'])]
  // Query each group and each event union independently. A user can visit on multiple devices.
  return Promise.all(directGroups.map(async ([label,filters])=>{
    const request=(names,extra=[])=>({
      dateRanges:[{startDate,endDate}],metrics:names.map(name=>({name})),
      dimensionFilter:and(...base,...filters,...extra),
    })
    const requests=[
      request(['totalUsers','sessions','engagedSessions','screenPageViews']),
      request(['totalUsers'],[list('eventName',deliberate)]),
      request(['totalUsers'],[list('eventName',[...deliberate,'scroll'])]),
    ]
    try{
      const {reports}=await ga(':batchRunReports',{requests})
      if(reports?.length!==requests.length)throw Error('Incomplete batch')
      return [label,...reports.flatMap(({metadata:m,rows=[],rowCount,metricHeaders},i)=>{
        const {metrics}=requests[i]
        if(m?.timeZone!=='Asia/Shanghai'||rows.length>1||rowCount>rows.length)
          throw Error('Unexpected GA response')
        if(m.subjectToThresholding||m.dataLossFromOtherRow||m.samplingMetadatas?.length){
          notices.push('美国 Direct 有数据受隐私阈值、抽样或截断影响，相关数字未显示。')
          return metrics.map(()=>'未知')
        }
        // GA4 omits both headers and rows when a valid filter matches no events.
        if(!rows.length)return metrics.map(()=>0)
        if(metricHeaders?.length!==metrics.length||metrics.some((v,j)=>v.name!==metricHeaders[j].name))
          throw Error('Unexpected metrics')
        const values=rows[0].metricValues.map(v=>Number(v.value))
        if(values.length!==metrics.length||values.some(v=>!Number.isSafeInteger(v)||v<0))throw Error('Bad metrics')
        return values
      })]
    }catch{
      notices.push('美国 Direct 部分数据未取得，未知值不代表零。')
      return [label,...requests.flatMap(r=>r.metrics.map(()=>'未知'))]
    }
  }))
}

// The shared GA property uses Asia/Shanghai (UTC+8). Use the same calendar days for both sources.
export function period(days=7,end) {
  const size=Number(days), offset=8*3600000, day=86400000
  const fmt=t=>new Date(t).toISOString().slice(0,10)
  const endDate=end??fmt(Date.now()+offset-day)
  if(![7,28].includes(size)||!/^\d{4}-\d{2}-\d{2}$/.test(endDate)||fmt(Date.parse(endDate))!==endDate)
    throw Error('Expected 7 or 28 days and optional end date YYYY-MM-DD')
  const startDate=fmt(Date.parse(endDate)-(size-1)*day)
  return {startDate,endDate,from:(Date.parse(startDate)-offset)/1000,to:(Date.parse(endDate)+day-offset)/1000}
}
export function sql({from,to}) {
  if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from>=to) throw Error('Bad dates')
  return `SELECT blob1 AS chart, blob2 AS category, blob3 AS site,
    SUM(_sample_interval) AS loads FROM ae_chart_loads
    WHERE toUnixTimestamp(timestamp) >= ${from} AND toUnixTimestamp(timestamp) < ${to}
      AND blob3 != 'ae-qa.example.org'
    GROUP BY blob1, blob2, blob3 ORDER BY loads DESC LIMIT 1001 FORMAT JSON`
}

async function token(file){
  const sa=JSON.parse(await readFile(file,'utf8'))
  const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url')
  const iat=Math.floor(Date.now()/1000), aud='https://oauth2.googleapis.com/token'
  const head=encode({alg:'RS256',typ:'JWT'})+'.'+encode({iss:sa.client_email,scope:'https://www.googleapis.com/auth/analytics.readonly',aud,iat,exp:iat+1800})
  const assertion=head+'.'+createSign('RSA-SHA256').update(head).sign(sa.private_key,'base64url')
  const result=await json(aud,{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})})
  if(!result.access_token)throw Error('Missing GA credentials')
  return result.access_token
}
async function json(url,options){
  const res=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(20000)})
  if(!res.ok)throw Error('Read failed, HTTP '+res.status)
  return res.json()
}
export async function collect(range,ga,cloud) {
  const result={range,notices:[]}
  const {startDate,endDate}=range
  if(ga)try{
    const meta=await ga('/metadata')
    const registered=new Set(meta.dimensions.map(d=>d.apiName))
    const missing=fields.filter(k=>!registered.has(field(k)))
    const report=async(dims,names,extra=[])=>{
      const data=await ga(':runReport',{
        dateRanges:[{startDate,endDate}],dimensions:dims.map(name=>({name})),
        metrics:[{name:'eventCount'},{name:'totalUsers'}],
        dimensionFilter:{andGroup:{expressions:[domain,list('eventName',names),...extra]}},
        orderBys:[{metric:{metricName:'eventCount'},desc:true}],limit:1000,
      })
      if(data.metadata?.timeZone!=='Asia/Shanghai')throw Error('GA time zone changed')
      if(data.metadata.subjectToThresholding||data.metadata.dataLossFromOtherRow||data.metadata.samplingMetadatas?.length||data.rowCount>1000)
        result.notices.push('GA4 可能有隐私阈值、抽样或截断，明细仅作参考。')
      return (data.rows||[]).map(row=>[...(row.dimensionValues||[]).map(v=>v.value),...row.metricValues.map(v=>Number(v.value))])
    }
    result.overview=await report(['hostName','eventName'],[...events,'share_landing'])
    if(missing.length)result.notices.push('GA4 缺少事件维度 '+missing.join('、')+'，暂不能完整细分。')
    if(!missing.includes('action')){
      // Ask GA for a unique count across the selected actions. Never sum users across rows.
      result.people=await report([],events,[list(field('action'),actions)])
      result.copies=await report([],events,[list(field('action'),actions.filter(a=>a.startsWith('copy_')))])
      const content=missing.includes('ae_content')?'pagePath':field('ae_content')
      result.actions=await report(['eventName',field('action'),content],events,[list(field('action'),actions)])
    }
    if(!missing.includes('ae_channel')&&!missing.includes('ae_content')){
      const shared=[list(field('ae_channel'),channels)]
      result.landings=await report([],['share_landing'],shared)
      result.toDashboard=await report([],['open_dashboard'],shared)
      result.returns=await report(['eventName',field('ae_channel'),field('ae_content')],['share_landing','open_dashboard'],shared)
    }
  }catch{result.notices.push('GA4 有查询未完成，请核对只读权限、时区及维度。')}
  else result.notices.push('未连接 GA4。')
  if(ga)result.usDirect=await usDirect(range,ga,result.notices)
  if(cloud)try{
    const rows=(await cloud(sql(range))).data
    if(!Array.isArray(rows)||!rows.every(r=>['external','unknown'].includes(r.category)&&Number(r.loads)>0))throw Error('Incomplete response')
    if(rows.length>1000)result.notices.push('图表加载仅列前 1,000 组，域名数为下限。')
    result.loads=rows.slice(0,1000).map(r=>[r.category==='unknown'?'来源未知':r.site,r.chart,Number(r.loads)])
    result.knownLoads=0
    result.unknownLoads=0
    for(const row of rows.slice(0,1000)){
      if(row.category==='external')result.knownLoads+=Number(row.loads)
      else result.unknownLoads+=Number(row.loads)
    }
    result.sites=new Set(rows.slice(0,1000).filter(r=>r.category==='external'&&r.site).map(r=>r.site)).size
  }catch{result.notices.push('外站加载数据不可用，检查数据集和只读权限。')}
  else result.notices.push('未连接外站图表统计。')
  return result
}
const labels={
  chart_embed:'嵌入面板',chart_snapshot:'图表快照',citation_copy:'引用文字',report_share:'月报分享',
  share_landing:'标记链接到访',open_dashboard:'从分享月报点进 Dashboard',
  open:'打开面板',copy_live:'复制动态 HTML',copy_fixed:'复制固定 HTML',copy_link:'复制链接',
  copy_post:'复制帖文',copy_citation:'复制引用',copy_image:'复制图片',download_png:'点击下载 PNG',
  download_svg:'点击下载 SVG',download:'点击保存月报',native:'系统分享已响应',native_file:'仅文件分享已响应',
  x_intent:'打开 X',linkedin_intent:'打开 LinkedIn',
  live_embed:'自动更新图表',fixed_embed:'固定图表',snapshot_link:'快照出处链接',snapshot_native:'快照系统分享',
  copy:'月报链接',post:'月报帖文',x:'X',linkedin:'LinkedIn',
  standards:'按标准统计域名',base:'Base 交易',inference:'OpenRouter 用量',erc8004:'ERC-8004 新注册',
  activity:'x402 每日活动',masumi:'Masumi 交易',olas:'Olas 交易',tempo:'Tempo MPP 事件',
  'acp-v2':'ACP V2 完成量','acp-legacy':'旧版 ACP 记录',facilitators:'按服务商统计活动','x402-monthly':'x402 月度趋势',
}
function table(headers,rows){
  if(!rows)return '未取得数据。'
  if(!rows.length)return '未观察到符合条件的记录。'
  const cell=(v,index)=>{
    const value=headers[index]==='渠道'&&v==='native'?'月报系统分享':Object.hasOwn(labels,v)?labels[v]:String(v)
    return value.replace(/^report_(\d{4}-\d{2})$/,'$1 月报').replace(/[|<>\r\n\[\]]/g,' ')
  }
  return [headers,headers.map(()=>'---'),...rows].map(row=>'| '+row.map(cell).join(' | ')+' |').join('\n')
}
export function render(r){
  const unique=rows=>rows?.[0]?.[1]??'暂无可报告人数'
  const heading=r.range.to-r.range.from===28*86400?'近四周':'一周'
  const parts=['# AgentEconomy '+heading+'传播报告',r.range.startDate+' 至 '+r.range.endDate+'，按 GA4 上海时区的自然日统计。',
    ...new Set(r.notices),
    '## 概览',
    table(['指标','结果'],[
      ['操作过分享或引用的用户',unique(r.people)],
      ['成功复制过内容或链接的用户',unique(r.copies)],
      ['可识别的外站主机数',r.sites??'未知'],
      ['这些外站的图表加载量（估计）',r.knownLoads??'未知'],
      ['来源未知的图片加载量（估计）',r.unknownLoads??'未知'],
      ['通过分享链接到访的用户',unique(r.landings)],
      ['在分享月报页点击 Dashboard 的用户',unique(r.toDashboard)],
    ]),
    '## 美国 Direct · 官网和 Dashboard',
    table(['访问分组','去重用户','会话','互动会话','浏览','主动操作用户','含滚动用户'],r.usDirect),
    '疑似自动化仅表示匹配 2026 年 12 月观察到的三组设备特征。其余访问仍可能含自动化。原始总量包含全部访问，各行由 GA4 独立统计，用户可能跨组。数据未过滤，访问未封禁。',
    '主动操作包括点击、图表操作、打开分享面板、复制引用等。最后一列合并主动操作与滚动后去重。互动会话按 GA4 定义统计。这些行为均不能验证真人身份。',
    '## 分享与引用操作',
    'GA4 在所选时段内去重，排除仅打开面板的用户。各行人数有重叠。下载点击、系统响应和打开社交平台都不能证明内容已公开发布。',
    table(['功能','操作','内容','次数','用户'],r.actions),
    '## 外站请求自动更新图表',
    '只覆盖使用新代码的自动更新图表。按抽样权重估计请求量，缓存、代理及来源隐藏会影响结果。公开引用需另行核实。',
    table(['来源主机','图表','加载次数估计'],r.loads),
    '## 分享链接带来的访问',
    '只计带有效渠道标记的到访，以及读者从这张月报点击 Dashboard 的动作。仅文件分享和无标记链接无法归因。',
    table(['行为','渠道','内容','次数','用户'],r.returns),
    '## 事件核对（包含打开面板）',table(['站点','事件','次数','用户'],r.overview)]
  return parts.join('\n\n')+'\n'
}
export function readClients(env=process.env){
  const file=env.GOOGLE_APPLICATION_CREDENTIALS, account=env.AE_CF_ACCOUNT_ID
  let auth
  const ga=file?async(path,body)=>{
    auth??=await token(file)
    return json(property+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
  }:null
  const cloud=account&&/^[a-f0-9]{32}$/.test(account)&&env.AE_CF_ANALYTICS_READ_TOKEN?
    query=>json('https://api.cloudflare.com/client/v4/accounts/'+account+'/analytics_engine/sql',{method:'POST',headers:{Authorization:'Bearer '+env.AE_CF_ANALYTICS_READ_TOKEN,'Content-Type':'text/plain'},body:query}):null
  return {ga,cloud}
}
async function main(){
  const {ga,cloud}=readClients()
  const result=await collect(period(...process.argv.slice(2)),ga,cloud)
  process.stdout.write(render(result))
  if(!result.overview&&!result.loads)process.exitCode=1
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main()
