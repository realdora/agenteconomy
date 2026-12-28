// Render the same data, cutoffs, grouping and watermark in the static build,
// dashboard, PNG snapshots and script-free SVGs. This factory is inlined
// into the dashboard shell. Keep it independent of DOM and Node globals.
export function chartTools(dark){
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
  function view({data,title,stack,config,mode,unit,custom,excluded=new Set(),field}){
      const size=parseInt(mode.range)
      const visible=custom?data.filter(r=>r.l>=custom.start&&r.l<=custom.end):mode.range==='ALL'?data:
        mode.range.endsWith('D')?data.filter(d=>d.l>day(data.at(-1).l,-size)):data.slice(-size)
      const selected=stack?.map((name,i)=>({name,i})).filter(({i})=>!excluded.has(i))
      const names=selected?.map(it=>it.name)
      const rows=group(visible,mode.field,unit), n=rows.length
      if(stack)for(const r of rows){
        r.parts=selected.map(({i})=>r.parts[i])
        r.v=sum(r.parts)
      }
      const share=mode.scale==='share',line=mode.style==='line'
      const prefix=(mode.field==='v2'?config.unit2:config.unit)==='usd'?'$':''
      const fmt=v=>v==null?'No record':prefix+v.toLocaleString('en-US')
      const last=rows.at(-1),prev=rows.at(-2)
      const period=r=>between(r.l,r.end)
      const span=between(visible[0].l,visible.at(-1).l)
      const partial=rows.some(r=>r.partial), missing=rows.some(r=>r.v==null)
      const displayTitle=unit&&unit!=='Daily'?title.replace(/^Daily /,unit+' ').replace(/per day$/,unit==='Weekly'?'per week':'per month'):title
      const total=!missing&&unit?fmt(sum(rows.map(r=>r.v))):null
      const scope = title === 'Daily x402 activity' ? config.subtitle || 'EVM transactions and Solana transfers'
        : stack ? 'EVM transactions and Solana transfers'
        : title === 'Base agentic transactions per day' ? 'Curated agent-related contracts'
        : title === 'ACP V2 completions per day' ? 'ACP V2 · EVM only'
        : title === 'Legacy ACP memos per day' ? 'Base · multiple memos per job'
        : title === 'ERC-8004 registrations per day' ? 'Mainnet registration events' : ''
      const caption=[stack?(share?'Share of '+(excluded.size?'selected ':'')+'x402 activity':'Daily x402 activity'+(excluded.size?' · Selected facilitators':'')):
        unit?(total?total+' in total':'Recorded '+unit.toLowerCase()+' totals'):
        title==='Domains by standard'?'Cloudflare Radar · Weekly domain scans':config.subtitle,
        scope,partial?'Partial periods included':'',missing?'Gaps indicate missing records':''].filter(Boolean).join(' · ')
      const shotTitle=field?displayTitle+' · '+field:displayTitle
      const s={rows,prefix,stack:names,palette:selected?.map(it=>colors()[it.i]),share,line,title:shotTitle,span,caption}
      return {s,visible,n,rows,share,line,fmt,last,prev,period,span,partial,missing,displayTitle,names}
  }
  function filename(key,mode,unit){
    return ['ae',key,mode.field,mode.range,unit||'native',mode.style,mode.scale,dark()?'dark':'light'].join('-').toLowerCase()+'.svg'
  }
  function figure(s,logo){
    const fg=dark()?'#effaf5':'#1c1b18', muted=dark()?'#b4c3b9':'#585e53', bg=dark()?'#14211d':'#fffefa'
    const {body,mark}=plot(s,674,s.stack?211:246,1)
    const text=(x,y,content,size,weight=450,color=fg)=>
      `<text x="${x}" y="${y}" text-anchor="${x>680?'end':'start'}" fill="${color}" font-family="Arial, sans-serif" font-size="${size}" font-weight="${weight}">${escape(content)}</text>`
    const brand=(x,y,w,alpha=1)=>`<g transform="translate(${x} ${y}) scale(${w/1000})" opacity="${alpha}">${logo}</g>`
    const legend=s.stack?.map((name,i)=>{
      const x=27+i*672/s.stack.length
      return `<rect x="${x}" y="340" width="9" height="9" rx="2" fill="${s.palette[i]}"/>`+text(x+14,349,name,name.length>14?10:12,500)
    }).join('')||''
    const label=s.title+' · '+s.span+' · '+s.caption
    const details=s.rows.map(r=>{
      const period=r.l===r.end?r.l:r.l+' to '+r.end
      const value=r.v==null?'missing':s.prefix+r.v
      if(!s.stack)return period+' '+value
      const parts=r.parts.map((v,i)=>s.stack[i]+' '+(s.share?(r.v?(v*100/r.v).toFixed(2)+'%':'n/a'):v))
      return period+' total '+value+' ('+parts.join(', ')+')'
    }).join('; ')
    return `<svg xmlns="http://www.w3.org/2000/svg" width="730" height="400" viewBox="0 0 730 400" role="img">
      <title>${escape(label)}</title><desc>${escape(details)}</desc>
      <rect width="730" height="400" fill="${bg}"/>
      ${text(28,40,s.title,s.title.length>36?20:24,600)}
      ${text(28,65,s.caption,s.caption.length>80?11:14,400,muted)}
      <g transform="translate(27 89)">${brand(mark.x,mark.y,mark.width,.095)}${body}</g>
      ${legend}
      <path d="M28 360H702" stroke="${muted}" opacity=".28"/>
      ${brand(28,372,124)}
      ${text(702,387,s.span,14,500,muted)}
    </svg>`
  }
  return {short,escape,day,date,between,sum,colors,plot,view,figure,filename}

}
