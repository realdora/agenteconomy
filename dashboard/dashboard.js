(() => {
  const $ = (selector, root=document) => root.querySelector(selector)
  const $$ = (selector, root=document) => [...root.querySelectorAll(selector)]
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const side = $('.side'), burger = $('.burger'), scrim = $('.scrim'), menu = $('.export')
  function drawer(open) {
    side.classList.toggle('open',open)
    scrim.classList.toggle('open',open)
    burger.setAttribute('aria-expanded',String(open))
    $('.main').inert = $('.topbar').inert = open
    document.body.classList.toggle('locked',open)
    if(open) $('.close').focus()
    else if(burger.offsetWidth) burger.focus()
  }
  burger.onclick = () => drawer(true)
  scrim.onclick = $('.close').onclick = () => drawer(false)
  matchMedia('(max-width: 860px)').addEventListener('change',()=>drawer(false))
  document.addEventListener('click',e=>{ if(!menu.contains(e.target)||e.target.closest('.menu a')) menu.open=false })
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape') {
      if(menu.open){ menu.open=false; $('summary',menu).focus() }
      if(side.classList.contains('open')) drawer(false)
    }
    if(e.key==='Tab'&&side.classList.contains('open')){
      const links=$$('a,button',side), first=links[0], last=links.at(-1)
      if(e.shiftKey && document.activeElement===first){ e.preventDefault(); last.focus() }
      else if(!e.shiftKey && document.activeElement===last){ e.preventDefault(); first.focus() }
    }
  })
  const number=$('#bignum')
  if(number) {
    const start = performance.now()
    const base = Number(number.dataset.v)
    const rate = Number(number.dataset.rate)
    const refreshMs = 1000
    let timer, lastPaint, previous = ''
    function paint(animate = false) {
      const now = performance.now()
      const elapsed = (now - start) / 1000
      const digits = Math.floor(base + elapsed * rate).toLocaleString('en-US')
      // Rebuild only on first paint or when the number gains a digit.
      if (previous.length !== digits.length) {
        number.replaceChildren(...Array.from(digits, (digit, i) => {
          const slot = document.createElement('span')
          slot.className = digit === ',' ? 'separator' : i >= digits.length - 3 ? 'digit accent' : 'digit'
          slot.textContent = digit
          return slot
        }))
      } else {
        for (let i = 0; i < digits.length; i++) {
          if (previous[i] === digits[i]) continue
          const slot = number.children[i]
          if (!animate || now - lastPaint > 1.5 * refreshMs) {
            slot.textContent = digits[i]
            continue
          }
          // One strip carries both glyphs at constant opacity, even on a carry.
          const strip = document.createElement('span')
          strip.className = 'reel'
          strip.dataset.from = previous[i]
          strip.textContent = digits[i]
          slot.replaceChildren(strip)
        }
      }
      lastPaint = now
      previous = digits
    }
    function syncCounter() {
      clearInterval(timer)
      if (document.hidden || reduced.matches || !(rate > 0)) return
      paint()
      timer = setInterval(() => paint(true), refreshMs)
    }
    document.addEventListener('visibilitychange', syncCounter)
    reduced.addEventListener('change', syncCounter)
    syncCounter()
  }
  for(const button of $$('[data-sort]')){
    button.onclick=()=>{
      const key=button.dataset.sort, entries=$('#entries'), dir=button.dataset.dir==='asc'?-1:button.dataset.dir==='desc'?1:key==='total'?-1:1
      for(const b of $$('[data-sort]')){delete b.dataset.dir;b.removeAttribute('aria-label')}
      button.dataset.dir=dir>0?'asc':'desc'
      button.setAttribute('aria-label',button.textContent+' sorted '+(dir>0?'ascending':'descending'))
      entries.append(...[...entries.children].sort((a,b)=>dir*(key==='name'?a.dataset.name.localeCompare(b.dataset.name):Number(a.dataset.total)-Number(b.dataset.total))))
    }
  }
  const short = new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2})
  const date = label => /^\d{4}-\d\d-\d\d$/.test(label)? new Date(label).toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric'}):label
  const escape = s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
  for(const box of $$('.chartv')){
    const card=box.closest('.chart'), data=JSON.parse(box.dataset.series)
    if(!data.length){box.textContent='No observations available'; continue}
    const summary = card.closest('.daily') ? $('.readout',card) : null
    const mode={field:'v',range:box.dataset.default,style:box.dataset.style}
    let renderedWidth, renderedHeight
    function draw(animate = true) {
      // The feeds can omit inactive dates. Filter on the UTC window, without inventing zeroes.
      const days=parseInt(mode.range)
      const series=mode.range==='ALL'?data:mode.range.endsWith('D')
        ? data.filter(r=>Date.parse(r.l)>Date.parse(data.at(-1).l)-days*86400000)
        : data.slice(-days)
      const n=series.length, vals=series.map(r=>r[mode.field]===null?null:Number(r[mode.field]||0))
      const prefix=(mode.field==='v'?box.dataset.unit:box.dataset.unit2)==='usd'?'$':''
      const fmt=v=>prefix+v.toLocaleString('en-US')
      const last=vals[n-1],prev=vals[n-2]
      if (summary) {
        const peak = series.reduce((a,b)=>a.v>=b.v?a:b)
        const lastWeek = data.slice(-7)
        const avg = lastWeek.reduce((sum,row)=>sum+row.v,0)/lastWeek.length
        const stat = (label,value,note) => '<div><small>'+label+'</small><strong>'+value+'</strong><small>'+note+'</small></div>'
        summary.innerHTML =
          stat('7-day average',fmt(Math.round(avg)),'Through '+date(lastWeek.at(-1).l)) +
          stat(n+'-day total',fmt(vals.reduce((a,b)=>a+b,0)),date(series[0].l)+' – '+date(series.at(-1).l)) +
          stat('Peak day',fmt(peak.v),date(peak.l))
      } else {
        const readout=$('.readout',card),change=$('span',readout)
        $('strong',readout).textContent=last>=1e10?prefix+short.format(last):fmt(last)
        const delta=prev?(last/prev-1)*100:null
        change.hidden=delta===null
        change.textContent=delta===null?'':(delta>0?'+':'')+delta.toFixed(1)+'%'
        change.className=delta<0?'negative':'positive'
        change.title=n>1?'Compared with '+date(series[n-2].l):''
        $('small',readout).textContent=date(series[n-1].l)+(prev!=null?' vs '+date(series[n-2].l):'')
      }
      const W=Math.max(160,box.clientWidth),H=box.clientHeight||200,baseline=H-28,top=15
      renderedWidth=W
      renderedHeight=H
      const max=Math.max(...vals,1), magnitude=10**Math.floor(Math.log10(max/4))
      const interval=Math.max(1,[1,1.25,1.5,2,2.5,3,4,5,6,8,10].find(v=>v*magnitude>=max/4)*magnitude)
      const ceil=4*interval, left=Math.max(35,...[1,2,3,4].map(t=>12+6.6*(prefix+short.format(t*interval)).length))
      const line=mode.style==='line',plot=W-left-8,step=plot/(line?Math.max(n-1,1):n)
      const x=i=>left+step*(line?i:i+.5), y=v=>baseline-(baseline-top)*v/ceil
      let g=''
      for(let j=0;j<=4;j++){
        const py=y(j*interval)
        g+='<line x1="'+left+'" x2="'+(W-5)+'" y1="'+py+'" y2="'+py+'" stroke="#e4e6df" stroke-dasharray="'+(j?'3 4':'none')+'"/><text x="'+(left-10)+'" y="'+(py+4)+'" text-anchor="end">'+prefix+short.format(j*interval)+'</text>'
      }
      const ticks=Math.min(n,Math.max(2,Math.floor(plot/80)+1))
      for(let j=0;j<ticks;j++){
        const i=Math.round(j*(n-1)/Math.max(ticks-1,1)), tx=Math.min(W-24,Math.max(left,x(i)))
        g+='<text x="'+tx+'" y="'+(H-5)+'" text-anchor="middle">'+escape(date(series[i].l))+'</text>'
      }
      // Keep the grid and labels steady. Reveal disconnected segments together
      // so gaps, the area and the last point all follow the same time axis.
      if(line) g+='<g class="trace">'
      if(line && vals.includes(null)){
        // Never join observations across an unverified day.
        vals.forEach((v,i)=>{
          if(v===null) return
          if(vals[i-1]!=null) g+='<line x1="'+x(i-1)+'" y1="'+y(vals[i-1])+'" x2="'+x(i)+'" y2="'+y(v)+'" stroke="#009e66" stroke-width="2.3"/>'
          g+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="2" fill="#009e66"/>'
        })
      } else if(line){
        const points=vals.map((v,i)=>x(i)+','+y(v)).join(' '),id='wash'+box.id
        g+='<defs><linearGradient id="'+id+'" x2="0" y2="1"><stop stop-color="#009e66" stop-opacity=".25"/><stop offset="1" stop-color="#009e66" stop-opacity=".025"/></linearGradient></defs>'
        g+='<polygon points="'+left+','+baseline+' '+points+' '+x(n-1)+','+baseline+'" fill="url(#'+id+')"/><polyline points="'+points+'" fill="none" stroke="#009e66" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>'
        g+='<circle cx="'+x(n-1)+'" cy="'+y(last)+'" r="6.8" fill="#009e66" opacity=".16"/><circle cx="'+x(n-1)+'" cy="'+y(last)+'" r="4" fill="#009e66" stroke="white" stroke-width="1.5"/>'
      } else {
        const width=Math.min(step*.72,46)
        g+=vals.map((v,i)=>{
          const height=v===null?baseline-top:v===0?2:Math.max(1,baseline-y(v))
          const fill=v===null?'#e2e0d9':v===0?'#6c9885':i===n-1?'#00865a':'#5abe98'
          const delay = Math.round(i*Math.min(12,180/Math.max(1,n-1)))
          const attrs = v>0 ? 'class="bar rise" style="--lag:'+delay+'ms"' : 'class="bar"'
          return '<rect '+attrs+' x="'+(x(i)-width/2)+'" y="'+(baseline-height)+'" width="'+width+'" height="'+height+'" rx="'+Math.min(3,width/4)+'" fill="'+fill+'"/>'
        }).join('')
      }
      if(line) g+='</g>'
      const play=animate && !reduced.matches
      box.innerHTML='<svg class="'+(play?'reveal-series':'')+'" aria-hidden="true" width="'+W+'" height="'+H+'">'+g+'<g class="cursor" visibility="hidden"><path d="M0 '+top+'V'+baseline+'" stroke="#308767" stroke-dasharray="3 3"/><circle r="4" stroke="white" stroke-width="1.5" fill="#00764b"/></g></svg><div class="tip" role="status"></div>'
      const marker=$('.cursor',box),tip=$('.tip',box)
      let active=n-1
      function show(i){
        // Exploration takes priority over an unfinished entrance.
        box.firstElementChild.classList.remove('reveal-series')
        active=Math.min(n-1,Math.max(0,i))
        const px=x(active), py=y(vals[active])
        marker.setAttribute('transform','translate('+px+' 0)')
        marker.setAttribute('visibility','visible')
        $('circle',marker).setAttribute('visibility',vals[active]===null?'hidden':'inherit')
        $('circle',marker).setAttribute('cy',py)
        tip.textContent=series[active].l+' · '+(vals[active]===null?'No record':fmt(vals[active]))
        tip.style.left=Math.max(0,Math.min(W-tip.offsetWidth,px-tip.offsetWidth/2))+'px'
        tip.style.top=Math.max(-20,py-tip.offsetHeight-10)+'px'
        tip.style.opacity=1
      }
      function hide(){marker.setAttribute('visibility','hidden');tip.style.opacity=0}
      const move=e=>show(Math.round((e.clientX-box.getBoundingClientRect().left-left)/step-(line?0:.5)))
      box.onpointermove=move
      box.onpointerdown=move
      box.onpointerleave=e=>{if(e.pointerType!=='touch') hide()}
      box.onblur=hide
      box.onfocus=()=>show(active)
      box.onkeydown=e=>{
        if(e.key==='Escape')hide()
        if(['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){
          e.preventDefault()
          show(e.key==='Home'?0:e.key==='End'?n-1:active+(e.key==='ArrowRight'?1:-1))
        }
      }
    }
    for(const button of $$('.pill',card)) button.onclick=e=>{
      if(button.classList.contains('on')) return draw()
      const key=Object.keys(mode).find(k=>button.dataset[k])
      mode[key]=button.dataset[key]
      for(const b of $$('.pill',button.parentElement)){
        b.classList.toggle('on',b===button)
        b.setAttribute('aria-pressed',String(b===button))
      }
      if(e.isTrusted&&window.aeTrack)window.aeTrack('chart_interaction',{page_type:'dashboard',interaction:key==='field'?'metric':key,selection:mode[key]})
      draw()
    }
    draw()
    // The observer fires once immediately. Do not restart or cut short a
    // transition on that first callback, or replay it on viewport changes.
    function resize(){
      if(renderedWidth!==Math.max(160,box.clientWidth)||renderedHeight!==(box.clientHeight||200)) draw(false)
    }
    if('ResizeObserver' in window)new ResizeObserver(resize).observe(box)
    else window.addEventListener('resize',resize)
  }
})()
