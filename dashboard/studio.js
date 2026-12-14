;(()=>{
  const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)]
  const root=document.documentElement, toggle=$('.theme-switch'), reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const dark=()=>root.dataset.theme==='dark'
  const redraw=[]
  function theme(){
    toggle.setAttribute('aria-checked',String(dark()))
    for(const pic of $$('.logo picture')){
      const url='/assets/transfer-'+(dark()?'dark':'light')
      $('source',pic).srcset=url+'-static.svg'
      $('img',pic).src=url+'.svg'
    }
    redraw.forEach(fn=>fn(false))
  }
  theme()
  toggle.onclick=()=>{
    root.dataset.theme=dark()?'light':'dark'
    try{localStorage.setItem('ae.theme',root.dataset.theme)}catch{}
    theme()
  }
  for(const b of $$('[data-open]'))b.onclick=()=>document.getElementById(b.dataset.open).showModal()
  for(const b of $$('[data-close]'))b.onclick=()=>b.closest('dialog').close()
  for(const d of $$('dialog'))d.onclick=e=>{
    const rect=d.getBoundingClientRect()
    if(e.target===d&&(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom))d.close()
  }
  const company=$('#company')
  if(company)company.onchange=()=>{
    for(const r of $$('.disclosure'))r.hidden=!!company.value&&r.dataset.company!==company.value
  }
  const short=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2})
  const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const iso=s=>/^\d{4}-\d\d-\d\d$/.test(s)
  const day=(s,n)=>new Date(Date.parse(s)+n*86400000).toISOString().slice(0,10)
  const date=(s,year=false)=>iso(s)?new Date(s).toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',...(year?{year:'numeric'}:{})}):s
  const between=(a,b)=>a===b?date(a,true):date(a,iso(a)&&a.slice(0,4)!==b.slice(0,4))+' – '+date(b,true)
  const sum=all=>all.reduce((a,b)=>a+b,0)
  const colors=()=>dark()?['#3bc395','#9fa7ff','#f2af62','#69b6ec','#fa8995','#919b98']:['#087859','#7463bb','#dd8630','#4385bb','#c85868','#969f99']
  // Group only the visible daily observations. Partial edge buckets carry their
  // true date span. Missing days remain unknown and invalidate a bucket total.
  function group(rows,key,grain){
    const periods=new Map()
    for(const {l,parts,...r} of rows){
      const start=grain==='Weekly'?day(l,-((new Date(l).getUTCDay()+6)%7)):grain==='Monthly'?l.slice(0,7)+'-01':l
      const end=grain==='Weekly'?day(start,6):grain==='Monthly'?new Date(Date.UTC(+l.slice(0,4),+l.slice(5,7),0)).toISOString().slice(0,10):l
      const bucket=periods.get(start)||{l,end:l,values:[],parts,start,through:end}
      bucket.end=l
      bucket.values.push(r[key])
      periods.set(start,bucket)
    }
    return [...periods.values()].map(({l,end,start,through,values,parts})=>({
      l,end,parts,partial:l!==start||end!==through,
      v:values.every(Number.isFinite)&&(!grain||values.length===1+(Date.parse(end)-Date.parse(l))/86400000)?sum(values):null
    }))
  }
  // Find clear horizontal runs between grid lines, in the coordinates of the
  // final plot. Use the same geometry for the live chart and the PNG.
  function watermark({rows,line,share},{left,width,top,base,x,y,bw,k}){
    const ratio=156/1000, band=(base-top)/4, gap=10*k
    const target=Math.min(382*k,Math.max(164*k,width*.42),width*.59,(band-8*k)/ratio)
    const center=left+width/2
    let best,score=-Infinity
    for(const scale of [1,.85,.7]){
      const w=target*scale,h=w*ratio
      for(let j=0;j<4;j++){
        const mid=top+(j+.5)*band, low=mid-h/2-gap, high=mid+h/2+gap
        let start=left+gap
        function opening(end){
          if(end-start<w)return
          // Prefer the center of the plot, with some breathing room near peaks.
          const near=Math.max(start+w/2,Math.min(center,end-w/2))
          const cx=.65*near+.35*(start+end)/2
          const rank=scale-0.8*Math.abs(cx-center)/width-.09*Math.abs(j-1)-.04*j
          if(rank>score){
            best={x:cx-w/2,y:mid-h/2,width:w,height:h}
            score=rank
          }
        }
        function block(a,b){
          opening(a-gap)
          start=Math.max(start,b+gap)
        }
        rows.forEach(({v},i)=>{
          const px=x(i)
          if(!line){
            // Missing observations draw full-height placeholders.
            const edge=v===null?top:v===0?base-2*k:y(share?100:v)
            if(edge<=high)block(px-bw/2,px+bw/2)
          }else if(v!==null){
            const py=y(v),prev=rows[i-1]?.v
            const ax=prev==null?px:x(i-1),ay=prev==null?py:y(prev)
            if(Math.max(ay,py)<low||Math.min(ay,py)>high)return
            // Clip the segment to the band. Its endpoints can both lie outside.
            if(ay===py)block(ax,px)
            else{
              const at=t=>ax+(px-ax)*Math.max(0,Math.min(1,(t-ay)/(py-ay)))
              block(at(ay<py?low:high),at(ay<py?high:low))
            }
          }
        })
        opening(left+width-gap)
      }
    }
    if(best)return best
    // A dense or 100% stacked plot needs its own strip above the top tick.
    const w=Math.min(target,206*k)
    return {x:center-w/2,y:4*k,width:w,height:w*ratio,reserved:true}
  }
  function plot(s,w,h,k=1){
    const {rows,prefix,stack,share,line,palette}=s, n=rows.length
    const text=dark()?'#acbab3':'#696f67',grid=dark()?'#34443e':'#dfE4dc',green=dark()?'#51dfac':'#008359'
    const high=Math.max(1,...rows.map(r=>r.v??0)), order=10**Math.floor(Math.log10(high/4))
    const interval=share?25:Math.max(1,Math.ceil([1,1.25,1.5,2,2.5,3,4,5,6,8,10].find(d=>d*order>=high/4)*order))
    const tick=j=>share?j*25+'%':prefix+short.format(interval*j)
    const left=k*Math.max(33,...[1,2,3,4].map(j=>11+tick(j).length*6.8))
    let top=14*k
    const base=h-30*k, width=w-left-10*k, step=width/(line&&n>1?n-1:n)
    const x=i=>left+step*(line&&n>1?i:i+.5), y=v=>base-(base-top)*v/(4*interval)
    const bw=Math.min(86*k,step*.82)
    const mark=watermark(s,{left,width,top,base,x,y,bw,k})
    if(mark.reserved)top=mark.y+mark.height+10*k
    const label=(a,b,t,anchor='middle')=>`<text x="${a}" y="${b}" text-anchor="${anchor}" fill="${text}" font-family="monospace" font-size="${11*k}">${escape(t)}</text>`
    let body=''
    for(let j=0;j<=4;j++){
      const py=y(j*interval)
      body+=`<path d="M${left} ${py}h${width}" stroke="${grid}" stroke-width="${k}" stroke-dasharray="${j?3*k+' '+4*k:'none'}"/>`+label(left-9*k,py+4*k,tick(j),'end')
    }
    const ticks=Math.min(n,Math.max(2,Math.floor((n-1)/Math.max(1,Math.ceil(72*k/step)))+1))
    for(let j=0;j<ticks;j++){
      const i=Math.round(j*(n-1)/Math.max(ticks-1,1))
      body+=label(Math.min(w-25*k,x(i)),h-6*k,date(rows[i].l))
    }
    if(line){
      body+='<g class="trace">'
      const groups=[]
      for(let i=0;i<n;i++)if(rows[i].v!==null){
        if(rows[i-1]?.v==null)groups.push([])
        groups.at(-1).push(i)
      }
      for(const path of groups){
        const pts=path.map(i=>x(i)+','+y(rows[i].v)).join(' '),i=path.at(-1)
        if(path.length>1){
          body+=`<polygon points="${x(path[0])},${base} ${pts} ${x(i)},${base}" fill="${green}" fill-opacity=".08"/><polyline points="${pts}" stroke-linejoin="round" fill="none" stroke="${green}" stroke-width="${2.25*k}"/>`
        }
        if(i===n-1||path.length===1)body+=`<circle cx="${x(i)}" cy="${y(rows[i].v)}" r="${4*k}" fill="${green}"/>`
      }
      body+='</g>'
    }else{
      rows.forEach(({v,parts},i)=>{
        let floor=0
        body+=`<g class="bar${v?' rise':''}" style="--lag:${Math.round(i*Math.min(12,180/n))}ms">`
        for(const [j,value] of (parts||[v]).entries()){
          if(parts&&!value)continue
          const color=parts?palette[j]:v===null?grid:v===0?'#829d92':i===n-1?green:(dark()?'#39aa85':'#57bc97')
          const size=share?100*value/v:value, height=value===null?base-top:value===0?2*k:y(floor)-y(floor+size)
          body+=`<rect fill="${color}" x="${x(i)-bw/2}" y="${y(floor)-height}" width="${bw}" height="${height}" rx="${parts?0:Math.min(2*k,bw/4)}"/>`
          floor+=size
        }
        body+='</g>'
      })
    }
    return {body,top,base,x,y,step,left,mark}
  }
  const dialog=$('#snapshot'), canvas=$('canvas',dialog), msg=$('[role=status]',dialog)
  const image=async url=>{const img=new Image();img.src=url;await img.decode();return img}
  async function snapshot(s){
    const ctx=canvas.getContext('2d'), ink=dark()?'#f4f4eb':'#191e19',muted=dark()?'#b4c3b9':'#5f695f'
    const bg=dark()?'#121e1b':'#faf9f4',w=1456,h=s.stack?449:510
    const {body,mark}=plot(s,w,h,2)
    const art=await image('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`))
    const logo=await image(dark()?root.dataset.darkMark:root.dataset.lightMark)
    ctx.fillStyle=bg;ctx.fillRect(0,0,1600,900)
    ctx.drawImage(logo,72,48,326,51)
    ctx.fillStyle=muted;ctx.textAlign='right';ctx.font='500 27px GeistMono,monospace'
    ctx.fillText(s.span,1528,88,1030)
    ctx.textAlign='left'
    ctx.fillStyle=dark()?'#364941':'#d7ded4';ctx.fillRect(72,137,w,2)
    ctx.fillStyle=ink;ctx.font='630 60px Geist,sans-serif';ctx.fillText(s.title,72,229,1410)
    ctx.fillStyle=muted;ctx.font='450 28px Geist,sans-serif';ctx.fillText(s.caption,73,287,1450)
    ctx.globalAlpha=dark()?.11:.092;ctx.drawImage(logo,72+mark.x,324+mark.y,mark.width,mark.height);ctx.globalAlpha=1
    ctx.drawImage(art,72,324)
    if(s.stack){
      ctx.font='500 22px Geist,sans-serif'
      const step=w/s.stack.length
      s.stack.forEach((name,i)=>{
        ctx.fillStyle=s.palette[i];ctx.fillRect(76+i*step,814,18,18)
        ctx.fillStyle=ink;ctx.fillText(name,107+i*step,832,step-41)
      })
    }
    const file=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
    if(!file)throw Error('PNG unavailable')
    const name='agenteconomy-'+s.title.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.png'
    const files=[new File([file],name,{type:'image/png'})]
    msg.textContent=''
    $('[data-save]',dialog).onclick=()=>{
      const link=document.createElement('a');link.download=name;link.href=URL.createObjectURL(file)
      link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    }
    const copy=$('[data-copy]',dialog), share=$('[data-share]',dialog)
    copy.hidden=!(navigator.clipboard?.write&&window.ClipboardItem)
    copy.onclick=async()=>{
      try{await navigator.clipboard.write([new ClipboardItem({'image/png':file})]);msg.textContent='Copied'}
      catch{msg.textContent='Clipboard unavailable. Save the PNG instead.'}
    }
    share.hidden=!navigator.canShare?.({files})
    share.onclick=async()=>{try{await navigator.share({files,title:s.title})}catch(e){if(e.name!=='AbortError')msg.textContent='Couldn’t share. Save the PNG instead.'}}
    dialog.showModal()
  }
  for(const box of $$('.chartv')){
    const card=box.closest('.chart'), data=JSON.parse(box.dataset.series)
    if(!data.length){box.textContent='No observations available';$('.controls',card).hidden=$('.chart-bottom',card).hidden=true;continue}
    const stack=JSON.parse(box.dataset.stack), grain=$('.grain',card), capture=$('.capture',card)
    const excluded=new Set()
    const mode={field:$('[data-field].on',card)?.dataset.field||'v',range:box.dataset.default,scale:'count',style:box.dataset.style}
    const heading=$('h2',card),title=heading.textContent, picker=$('.date-choice',card)
    let custom,prevWidth,prevHeight
    function draw(animate=true){
      const size=parseInt(mode.range)
      const visible=custom?data.filter(r=>r.l>=custom.start&&r.l<=custom.end):mode.range==='ALL'?data:
        mode.range.endsWith('D')?data.filter(d=>d.l>day(data.at(-1).l,-size)):data.slice(-size)
      const selected=stack?.map((name,i)=>({name,i})).filter(({i})=>!excluded.has(i))
      const names=selected?.map(it=>it.name)
      const unit=grain?.value, rows=group(visible,mode.field,unit), n=rows.length
      if(stack)for(const r of rows){
        r.parts=selected.map(({i})=>r.parts[i])
        r.v=sum(r.parts)
      }
      const share=mode.scale==='share',line=mode.style==='line'
      const prefix=(mode.field==='v2'?box.dataset.unit2:box.dataset.unit)==='usd'?'$':''
      const fmt=v=>v==null?'No record':prefix+v.toLocaleString('en-US')
      const last=rows.at(-1),prev=rows.at(-2),field=$('[data-field].on',card)?.textContent
      const period=r=>between(r.l,r.end)
      const span=between(visible[0].l,visible.at(-1).l)
      const partial=rows.some(r=>r.partial), missing=rows.some(r=>r.v==null)
      const displayTitle=unit&&unit!=='Daily'?title.replace(/^Daily /,unit+' ').replace(/per day$/,unit==='Weekly'?'per week':'per month'):title
      heading.textContent=displayTitle
      const total=!missing&&unit?fmt(sum(rows.map(r=>r.v))):null
      const caption=[stack?(share?'Share of '+(excluded.size?'selected ':'')+'x402 activity':'Daily x402 activity'+(excluded.size?' · Selected facilitators':'')):
        unit?(total?total+' in total':'Recorded '+unit.toLowerCase()+' totals'):
        title==='Domains by standard'?'Cloudflare Radar · Weekly domain scans':$('.chart-sub',card)?.textContent,
        partial?'Partial periods included':'',missing?'Gaps indicate missing records':''].filter(Boolean).join(' · ')
      const shotTitle=field?displayTitle+' · '+field:displayTitle
      const s={rows,prefix,stack:names,palette:selected?.map(it=>colors()[it.i]),share,line,title:shotTitle,span,caption}
      capture.onclick=async()=>{
        capture.disabled=true
        try{await snapshot(s)}catch{ $('.timeframe',card).textContent='Snapshot unavailable. Try again.' }
        finally{capture.disabled=false}
      }
      $('.timeframe',card).textContent=[span,partial?'Partial periods included':'',missing?'Missing records':''].filter(Boolean).join(' · ')
      const readout=$('.readout',card)
      if(card.closest('.daily')){
        const peak=visible.reduce((a,b)=>a.v>=b.v?a:b)
        const avg=visible.slice(-7)
        const stat=(l,v,d)=>`<div><small>${l}</small><strong>${v}</strong><small>${d}</small></div>`
        readout.innerHTML=stat(avg.length+'-day average',fmt(Math.round(sum(avg.map(r=>r.v))/avg.length)),'Through '+date(avg.at(-1).l))+
          stat(visible.length+'-day total',fmt(sum(visible.map(r=>r.v))),date(visible[0].l)+' – '+date(visible.at(-1).l))+
          stat('Peak day',fmt(peak.v),date(peak.l))
      }else{
        const change=$('span',readout)
        $('strong',readout).textContent=last.v>=1e10?prefix+short.format(last.v):fmt(last.v)
        const delta=prev?.v&&last.v!=null&&!last.partial&&!prev.partial?(last.v/prev.v-1)*100:null
        change.hidden=delta===null
        change.textContent=delta===null?'':(delta>0?'+':'')+delta.toFixed(1)+'%'
        change.className=delta<0?'negative':'positive'
        $('small',readout).textContent=(stack?(excluded.size?'selected · ':'total · '):'')+(last.l===last.end?date(last.l):period(last))+
          (delta!==null?' vs '+date(prev.l):last.partial?' · Partial period':'')
      }
      if(stack){
        const legend=$('.stack-key',card)
        if(!legend.children.length){
          legend.innerHTML=stack.map((name,i)=>`<button aria-pressed="true" type="button"><i></i>${escape(name)}</button>`).join('')
          for(const [i,b] of $$('button',legend).entries())b.onclick=()=>{
            if(excluded.has(i))excluded.delete(i)
            else if(excluded.size===stack.length-1)excluded.clear()
            else excluded.add(i)
            draw()
          }
        }
        for(const [i,b] of $$('button',legend).entries()){
          b.setAttribute('aria-pressed',String(!excluded.has(i)))
          $('i',b).style.background=colors()[i]
        }
      }
      const W=prevWidth=Math.max(160,box.clientWidth),H=prevHeight=box.clientHeight||220
      const {body,x,y,top,base,step,left,mark}=plot(s,W,H)
      box.innerHTML=`<div class="watermark" aria-hidden="true" style="left:${mark.x}px;top:${mark.y}px;width:${mark.width}px;height:${mark.height}px"></div><svg width="${W}" height="${H}" class="${animate&&!reduced.matches?'reveal-series':''}" aria-hidden="true">${body}<g class="cursor" visibility="hidden"><path d="M0 ${top}V${base}" stroke="currentColor" opacity=".55" stroke-dasharray="3 3"/><circle r="4" fill="currentColor" stroke="white"/></g></svg><div class="tip" role="status"></div>`
      const marker=$('.cursor',box),tip=$('.tip',box)
      let active=n-1
      function show(i){
        $('svg',box).classList.remove('reveal-series')
        active=Math.min(n-1,Math.max(0,i))
        const row=rows[active],px=x(active),py=y(share?100:row.v)
        marker.setAttribute('transform','translate('+px+' 0)')
        marker.setAttribute('visibility','visible')
        $('circle',marker).setAttribute('visibility',stack||row.v==null?'hidden':'inherit')
        $('circle',marker).setAttribute('cy',py)
        tip.textContent=period(row)+' · '+fmt(row.v)
        if(stack)names.forEach((name,j)=>{
          const item=document.createElement('span')
          item.textContent=name+'  '+fmt(row.parts[j])+(row.v?'  '+(row.parts[j]*100/row.v).toFixed(2)+'%':'')
          tip.append(item)
        })
        const tw=tip.offsetWidth,th=tip.offsetHeight
        let tx=Math.max(0,Math.min(W-tw,stack?(px<W/2?px+12:px-tw-12):px-tw/2))
        let ty=Math.max(-8,stack?top:py-th-10)
        const right=mark.x+mark.width,bottom=mark.y+mark.height
        if(tx<right+6&&tx+tw>mark.x-6&&ty<bottom+6&&ty+th>mark.y-6){
          if(!stack&&py+10+th<=H&&py>=bottom)ty=py+10
          else if(px+12>=right&&px+12+tw<=W)tx=px+12
          else if(px-12<=mark.x&&px-12-tw>=0)tx=px-12-tw
          else if(bottom+8+th<=H)ty=bottom+8
          else if(mark.y>=th+8)ty=mark.y-th-8
        }
        tip.style.left=tx+'px'
        tip.style.top=ty+'px'
        tip.style.opacity=1
      }
      const hide=()=>{marker.setAttribute('visibility','hidden');tip.style.opacity=0}
      box.onpointermove=box.onpointerdown=e=>show(Math.round((e.clientX-box.getBoundingClientRect().left-left)/step-(line?0:.5)))
      box.onpointerleave=e=>{if(e.pointerType!=='touch')hide()}
      box.onblur=hide;box.onfocus=()=>show(active)
      box.onkeydown=e=>{
        if(e.key==='Escape')hide()
        if(['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){
          e.preventDefault();show(e.key==='Home'?0:e.key==='End'?n-1:active+(e.key==='ArrowRight'?1:-1))
        }
      }
    }
    const select=(group,button)=>$$('.pill',group).forEach(b=>{b.classList.toggle('on',b===button);b.setAttribute('aria-pressed',String(b===button))})
    for(const button of $$('.pill',card))button.onclick=e=>{
      const key=Object.keys(mode).find(k=>button.dataset[k])
      if(key==='range'){custom=null;picker?.classList.remove('on')}
      mode[key]=button.dataset[key]
      select(button.parentElement,button)
      if(e.isTrusted&&window.aeTrack)window.aeTrack('chart_interaction',{page_type:'dashboard',interaction:key==='field'?'metric':key,selection:mode[key]})
      draw()
    }
    if(grain)grain.onchange=()=>draw()
    if(picker)picker.onclick=()=>{
      const dlg=$('#dates'),form=$('form',dlg),{start,end}=form.elements
      for(const field of [start,end]){field.min=data[0].l;field.max=data.at(-1).l;field.setCustomValidity('');field.oninput=()=>end.setCustomValidity('')}
      start.value=custom?.start||(mode.range==='ALL'?data[0]:data.at(-parseInt(mode.range))||data[0]).l
      end.value=custom?.end||end.max
      form.onsubmit=e=>{
        e.preventDefault()
        if(!data.some(r=>r.l>=start.value&&r.l<=end.value)){
          end.setCustomValidity('Choose a range containing at least one observation.');end.reportValidity();return
        }
        custom={start:start.value,end:end.value}
        const b=$('[data-range]',card)
        if(b)select(b.parentElement,null)
        picker.classList.add('on');dlg.close();draw()
      }
      dlg.showModal()
    }
    draw();redraw.push(draw)
    new ResizeObserver(()=>{if(prevWidth!==Math.max(160,box.clientWidth)||prevHeight!==(box.clientHeight||220))draw(false)}).observe(box)
  }
})()
