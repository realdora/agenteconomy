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
  document.addEventListener('ae-theme-change',theme)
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
  const {short,escape,day,date,between,sum,colors,plot,view,figure,filename}=chartTools(dark)
  const distribution = chartDistribution(window)
  distribution.arrival()
  function openReuse({s,custom,excluded,mode,unit,config,card}){
    const pane=$('#reuse'), code=$('textarea',pane), status=$('[role=status]',pane)
    const preview=$('img',pane), live=$('[data-kind=live]',pane)
    const source=distribution.sourcePath(config.figure)
    const anchor=card.id?'#'+card.id:''
    const citeURL='https://dashboard.agenteconomy.to'+source+anchor
    const item=config.figure
    let kindSelected
    const attr=t=>escape(t).replaceAll('"','&quot;')
    const themeMark=atob((dark()?root.dataset.darkMark:root.dataset.lightMark).split(',')[1])
    const svg=figure(s,themeMark.slice(themeMark.indexOf('<g '),themeMark.lastIndexOf('</svg>')))
    const frozen='data:image/svg+xml;base64,'+btoa(Array.from(new TextEncoder().encode(svg),c=>String.fromCharCode(c)).join(''))
    live.disabled=!!(custom||excluded.size||!config.figure)
    const file=filename(item,mode,unit)
    const url=new URL('/assets/'+file,location.origin).href
    const local=location.hostname==='127.0.0.1'||location.hostname==='localhost'
    const selected=excluded.size?' Selected facilitators: '+s.stack.join(', ')+'.':''
    const citation='AgentEconomy. “'+s.title+'.” '+s.span+'. '+s.caption+'.'+selected+' '+citeURL
    const copy=$('[data-copy-text]',pane)
    const image=$('[data-vector]',pane)
    image.href=frozen
    image.download=(config.figure||'chart')+'-'+s.rows.at(-1).l.replaceAll(' ','-')+'.svg'
    preview.alt=s.title+' · '+s.span
    function pick(kind){
      kindSelected=kind
      const rolling=kind==='live', cite=kind==='cite', src=rolling?distribution.imageURL(file):frozen
      const here=distribution.link(item,rolling?'live_embed':'fixed_embed')
      for(const b of $$('[data-kind]',pane))b.setAttribute('aria-pressed',String(b.dataset.kind===kind))
      const label=s.title+' · AgentEconomy'+(rolling?'':' · '+s.span)
      code.value=cite?citation:`<a href="${attr(here)}"><img src="${src}" referrerpolicy="strict-origin" width="730" height="400" style="max-width:100%;height:auto" alt="${attr(label)}"></a>`
      code.setAttribute('aria-label',cite?'Citation':'Embed HTML')
      code.scrollTop=0;code.scrollLeft=0
      status.textContent=''
      copy.textContent=cite?'Copy citation':'Copy HTML'
      image.hidden=kind!=='fixed'
      $('p',pane).textContent=cite?'The citation includes the observation period and source page.':
        rolling?'Follows dashboard updates with the same range, metric and style.'+(local?' This preview link works on this device only.':location.hostname==='dashboard.agenteconomy.to'?' We count image requests by referring domain when available.':''):
        (live.disabled?'Custom dates and filters use a fixed chart. ':'')+'The image travels with the HTML and keeps today’s values.'
      preview.onerror=()=>{if(rolling){live.disabled=true;pick('fixed');status.textContent='Live image unavailable. Showing a fixed copy.'}}
      preview.src=rolling?url:frozen
    }
    for(const b of $$('[data-kind]',pane))b.onclick=()=>pick(b.dataset.kind)
    code.onclick=()=>code.select()
    image.onclick=()=>distribution.send('chart_embed',item,'download_svg')
    copy.onclick=async()=>{
      const kind=kindSelected
      try{
        await navigator.clipboard.writeText(code.value)
        status.textContent='Copied'
        if(kind==='cite')distribution.send('citation_copy',item,'copy_citation')
        else distribution.send('chart_embed',item,kind==='live'?'copy_live':'copy_fixed')
      }
      catch{code.focus();code.select();status.textContent='Selected. Use your device’s Copy command.'}
    }
    pick(live.disabled?'fixed':'live')
    pane.showModal()
    distribution.send('chart_embed',item,'open')
  }

  const dialog=$('#snapshot'), canvas=$('canvas',dialog), msg=$('[role=status]',dialog)
  const image=async url=>{const img=new Image();img.src=url;await img.decode();return img}
  async function snapshot(s,item){
    const record=action=>distribution.send('chart_snapshot',item,action)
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
      link.click();record('download_png');setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    }
    $('[data-source-link]',dialog).onclick=async()=>{
      try{
        await navigator.clipboard.writeText(distribution.link(item,'snapshot_link'))
        msg.textContent='Source link copied'
        record('copy_link')
      }catch{msg.textContent='Clipboard unavailable.'}
    }
    const copy=$('[data-copy]',dialog), share=$('[data-share]',dialog)
    copy.hidden=!(navigator.clipboard?.write&&window.ClipboardItem)
    copy.onclick=async()=>{
      try{await navigator.clipboard.write([new ClipboardItem({'image/png':file})]);msg.textContent='Copied';record('copy_image')}
      catch{msg.textContent='Clipboard unavailable. Save the PNG instead.'}
    }
    const payload={files,title:s.title,url:distribution.link(item,'snapshot_native')}
    const withLink=navigator.canShare?.(payload)
    share.hidden=!withLink&&!navigator.canShare?.({files})
    share.onclick=async()=>{try{await navigator.share(withLink?payload:{files,title:s.title});record(withLink?'native':'native_file')}catch(e){if(e.name!=='AbortError')msg.textContent='Couldn’t share. Save the PNG instead.'}}
    dialog.showModal()
    record('open')
  }
  for(const box of $$('.chartv')){
    const card=box.closest('.chart'), data=JSON.parse(box.dataset.series)
    if(!data.length){box.textContent='No observations available';$('.controls',card).hidden=$('.chart-bottom',card).hidden=true;continue}
    const stack=JSON.parse(box.dataset.stack), grain=$('.grain',card), capture=$('.capture',card)
    const excluded=new Set()
    const mode={field:$('[data-field].on',card)?.dataset.field||'v',range:box.dataset.default,scale:'count',style:box.dataset.style}
    const heading=$('h2',card),title=heading.textContent, picker=$('.date-choice',card)
    const reading=$('.chart-reading',card)
    let custom,prevWidth,prevHeight,inspected
    function draw(animate=true){
      if(!box.clientWidth)return
      const field=$('[data-field].on',card)?.textContent, unit=grain?.value
      const config={...box.dataset,subtitle:$('.chart-sub',card)?.textContent}
      const {s,visible,n,rows,share,line,fmt,last,prev,period,span,partial,missing,displayTitle,names}=
        view({data,title,stack,config,mode,unit,custom,excluded,field})
      heading.textContent=displayTitle
      const interval=[span,partial?'Partial periods included':''].filter(Boolean).join(' · ')
      box.setAttribute('aria-label',[s.title,stack?(share?'Share':'Counts'):null,interval,
        'Use arrow keys to explore values.'].filter(Boolean).join('. '))
      if(picker){
        const label=custom?'Custom date range, '+between(custom.start,custom.end):'Date range, '+span
        picker.setAttribute('aria-label',label)
        picker.title=label
        picker.classList.toggle('on',!!custom)
        picker.setAttribute('aria-pressed',String(!!custom))
      }
      $('.reuse',card).onclick=()=>openReuse({s,custom,excluded,mode,unit,config,card})
      capture.onclick=async()=>{
        capture.disabled=true
        try{await snapshot(s,config.figure)}catch{ $('.timeframe',card).textContent='Snapshot unavailable. Try again.' }
        finally{capture.disabled=false}
      }
      $('.timeframe',card).textContent=interval
      $('.gap-note',card).hidden=!missing
      const readout=$('.readout',card)
      if(card.closest('.daily')){
        const complete=visible.every(r=>Number.isFinite(r.v))
        const peak=complete?visible.reduce((a,b)=>a.v>=b.v?a:b):null
        const avg=visible.slice(-7)
        const stat=(l,v,d)=>`<div><small>${l}</small><strong>${v}</strong><small>${d}</small></div>`
        readout.innerHTML=stat(avg.length+'-day average',avg.every(r=>Number.isFinite(r.v))?fmt(Math.round(sum(avg.map(r=>r.v))/avg.length)):'—','Through '+date(avg.at(-1).l))+
          stat(visible.length+'-day total',complete?fmt(sum(visible.map(r=>r.v))):'—',date(visible[0].l)+' – '+date(visible.at(-1).l))+
          stat('Peak day',peak?fmt(peak.v):'—',peak?date(peak.l):'Data gap')
      }else{
        const change=$('span',readout)
        $('strong',readout).textContent=last.v>=1e10?s.prefix+short.format(last.v):fmt(last.v)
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
          legend.innerHTML=stack.map(name=>`<button aria-pressed="true" type="button"><i></i><span>${escape(name)}</span><b></b><small></small></button>`).join('')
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
      // Keep values below narrow plots, even as the cursor crosses the centre.
      const docked=W<520
      reading.hidden=!docked
      box.classList.toggle('docked',docked)
      const entries=$$('.stack-key button',card).map(button=>[$('b',button),$('small',button)])
      function read(row){
        $('span',reading).textContent=period(row)
        $('strong',reading).textContent=(excluded.size?'Selected · ':'')+fmt(row.v)
        let j=0
        for(const [i,[count,percent]] of entries.entries()){
          // parts contains only the visible series, in original legend order.
          const value=excluded.has(i)?null:row.parts[j++]
          count.textContent=value==null?'—':fmt(value)
          percent.textContent=value==null||!row.v?'—':(value*100/row.v).toFixed(2)+'%'
        }
      }
      const {body,x,y,top,base,step,left,mark}=plot(s,W,H)
      box.innerHTML=`<div class="watermark" aria-hidden="true" style="left:${mark.x}px;top:${mark.y}px;width:${mark.width}px;height:${mark.height}px"></div><svg width="${W}" height="${H}" class="${animate&&!reduced.matches?'reveal-series':''}" aria-hidden="true">${body}<g class="cursor" visibility="hidden"><path d="M0 ${top}V${base}" stroke="currentColor" opacity=".55" stroke-dasharray="3 3"/><circle r="4" fill="currentColor" stroke="white"/></g></svg><div class="tip" role="status"></div>`
      const marker=$('.cursor',box),tip=$('.tip',box)
      let active=n-1
      function show(i,restoring=false){
        active=Math.min(n-1,Math.max(0,i))
        const row=rows[active],px=x(active),py=y(share?100:row.v)
        if(row.l===inspected&&marker.getAttribute('visibility')==='visible')return
        inspected=row.l
        if(!restoring)$('svg',box).classList.remove('reveal-series')
        marker.setAttribute('transform','translate('+px+' 0)')
        marker.setAttribute('visibility','visible')
        $('circle',marker).setAttribute('visibility',stack||row.v==null?'hidden':'inherit')
        $('circle',marker).setAttribute('cy',py)
        if(docked){
          read(row)
          tip.textContent=period(row)+' · '+fmt(row.v)+(stack?' · '+names.map((name,j)=>
            name+' '+(share?(row.v?(row.parts[j]*100/row.v).toFixed(2)+'%':'n/a'):fmt(row.parts[j]))).join(', '):'')
          return
        }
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
      const hide=()=>{
        inspected=undefined
        marker.setAttribute('visibility','hidden')
        tip.style.opacity=0
        tip.textContent=''
        if(docked)read(last)
      }
      const previous=inspected==null?-1:rows.findIndex(r=>r.l===inspected)
      if(previous>=0)show(previous,true)
      else {inspected=undefined;if(docked)read(last)}
      box.onpointermove=box.onpointerdown=e=>{
        if(!e.isPrimary)return
        if(e.type==='pointerdown'&&e.pointerType!=='mouse')box.setPointerCapture(e.pointerId)
        show(Math.round((e.clientX-box.getBoundingClientRect().left-left)/step-(line?0:.5)))
      }
      box.onpointercancel=hide
      box.onpointerleave=e=>{if(e.pointerType==='mouse'&&!docked)hide()}
      box.onblur=()=>{if(!docked)hide()}
      box.onfocus=()=>show(active)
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
      if(key==='range')custom=null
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
        dlg.close();draw()
      }
      dlg.showModal()
    }
    box.addEventListener('ae-chart-show',()=>draw())
    draw();redraw.push(draw)
    new ResizeObserver(()=>{if(prevWidth!==Math.max(160,box.clientWidth)||prevHeight!==(box.clientHeight||220))draw(false)}).observe(box)
  }
})()
