// Offline editorial view. Never served by the site.
const esc = s => String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const source = (url,name) => '<a target="_blank" rel="noopener noreferrer" href="'+esc(new URL(url,"https://agenteconomy.to").href)+'">'+esc(name)+' ↗</a>';
export function renderQueue({asOf,rows,study,flags,checked}){
  const info={due:"待复核",soon:"一周内",current:"未到期"};
  const what={changed:"内容变更",missing:"当期未收录",new:"新增披露"};
  const status=checked?(flags.length?flags.length+" 项变动需查看":"与本次披露文件一致"):"本次未比对披露文件";
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Learn · 复核清单</title><style>
  *{box-sizing:border-box}body{max-width:970px;margin:6vh auto 12vh;padding:0 5%;font:16px/1.65 system-ui;color:#1c1b18;background:#faf9f5}
  header{display:flex;flex-wrap:wrap;justify-content:space-between;border-bottom:1px solid #17523e;padding-bottom:15px}
  h1{font-size:clamp(30px,5vw,47px);letter-spacing:-.05em;line-height:1.15;margin:38px 0 15px}
  h2{margin:36px 0 10px}p,small,header{color:#586158}b,a,h1 em{color:#006948}small{font-size:14px}
  details{background:#fffefa;border:1px solid #dfded6;border-radius:10px;margin-bottom:9px;padding:15px 20px}
  summary{cursor:pointer;font-weight:600;line-height:1.4}summary small{font-weight:400;display:block;margin:6px 0 0 18px}
  summary span{color:#00734e;font-size:13px;font-weight:550;float:right;margin-left:10px}
  .due,.soon{color:#ad411b}a{display:block;text-underline-offset:4px;margin:9px 0;overflow-wrap:anywhere}summary:hover{color:#00734e}
  </style><header><b>AgentEconomy &nbsp; / &nbsp; Learn</b><span>内部复核清单 · ${esc(asOf)}</span></header>
  <h1>下一次要看<em>什么？</em></h1>
  <p>截至清单生成日，${rows.filter(g=>g.status==="due").length} 篇到期，${rows.filter(g=>g.status==="soon").length} 篇将在一周内到期。展开文章可查看复核要点和参考来源。日期与披露比对结果是当次快照。</p>
  <h2>入门指南</h2>
  ${rows.map(g=>`<details><summary><span class="${g.status}">${info[g.status]}</span>${esc(g.title)}
  <small>${g.due} 复核 · 每 ${g.reviewDays} 天 · 上次 ${g.reviewed}</small></summary>
  <p>${({x402:"核对协议流程、交易计数单位和支付结算条件。",ucp:"核对标准定义、网站扫描覆盖和结账能力的区别。",listings:"核对去重和分页规则，保留文中的历史数字与日期。",agents:"核对注册口径，区分身份、活跃度和人数。"})[g.metric]}检查答案和测验是否仍成立。</p>
  ${g.sources.map(s=>source(s.url,s.name)).join("")}</details>`).join("")}
  <h2>原创研究</h2><details open><summary>How AI shapes what we buy<small>2026-12-14 留档 · ${status}</small></summary>
  ${flags.map(f=>'<p>'+what[f.kind]+' · '+esc(f.id)+' '+esc(f.fields.join(", "))+'</p>').join("")}
  <p>这里对照的是本地披露文件。原网页仍需人工打开核对。发现更正就标注原因和日期，新样本另开一期。</p>
  ${study.map(r=>source(r.url,r.company+" · "+r.date+" · "+r.observed)).join("")}</details>
  <h2>编辑节奏</h2><p>每周查看一次新增问题和来源变动。每月挑一个有证据的问题写新稿，并先处理到期内容。数据更新不会给文章重新盖日期，正文与出处核实后才改复核日期。</p>
  </html>`;
}
