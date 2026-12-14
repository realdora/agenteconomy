(()=>{const $=q=>document.querySelector(q);
const motion=matchMedia('(prefers-reduced-motion: reduce)'),tau=2*Math.PI;
const {sin,cos,abs,min,max,PI,sqrt}=Math;
const clamp=(v,a,b)=>max(a,min(v,b));
function animate(canvas,paint){
 let t=0,last=0,raf=0,inView=false;
 function frame(now){
  raf=0
  if(!inView||document.hidden)return;
  const dt=last&&!motion.matches?min(.06,(now-last)/1000):0
  last=now;t+=dt;paint(t,dt)
  if(!motion.matches)raf=requestAnimationFrame(frame)
 }
 function update(){
  last=0;
  if(!raf&&inView&&!document.hidden)raf=requestAnimationFrame(frame)
 }
 motion.addEventListener('change',update);
 document.addEventListener('visibilitychange',update)
 new IntersectionObserver(([e])=>{inView=e.isIntersecting;update()}).observe(canvas);
 paint(0,0)
 return update
}

const c=$('#weave'),g=c.getContext('2d'),topics=[...document.querySelectorAll('.switches button')]
const topicLink=$('#ribbon-link')
let chosen=topics.findIndex(b=>b.getAttribute('aria-pressed')==='true'),active=chosen,previous=null,start=0,dx=0,dy=0,xx=0,yy=0,held=false,twist=0,move=0
const scratch=document.createElement('canvas')
scratch.width=c.width;scratch.height=c.height
const buffer=scratch.getContext('2d')
function ink(x,y){
 const color=g.createLinearGradient(-x,-y,x,y)
 const shade=[[0,'#005139'],[.2,'#008956'],[.43,'#007750'],[.65,'#005033'],[.86,'#00875a'],[1,'#00a96d']]
 if(y===0)shade.push([.078,'#00623f'],[.92,'#009f65'])
 shade.forEach(([stop,colorValue])=>color.addColorStop(stop,colorValue))
 return color
}
const yarn=ink(92,54),wave=ink(168,0)
function strand(k,t,width,opacity){
 const glow=cos(k*tau-t*.89)
 g.globalAlpha=opacity+.11*glow
 g.lineWidth=width*(1+.09*glow)
 g.stroke()
}
// The three original print constructions from the Olas, x402 and Tempo cards.
// Motion follows the parameters of each construction, never the card image.
function olas(t){
 const phase=.39*t+.46*xx+.26*yy+twist
 g.rotate(-.16+.28*phase+.046*sin(t*.4))
 g.scale(1.86,1.86)
 g.strokeStyle=yarn
 for(let i=0;i<34;i++){
  const k=i/33
  g.beginPath()
  g.ellipse(0,0,103,34+(12+yy*4)*cos(k*8+phase),k*PI,0,tau)
  strand(k,t,.71,.76)
 }
}
// Sample a cubic and one third of its derivative. Restricting the original
// curve to [edge, 1-edge] leaves the crossing and its velocity intact.
const edge=.18, middle=1-2*edge
function sample(a,b,c,d,p,out,index){
 const q=1-p,ab=q*a+p*b,bc=q*b+p*c,cd=q*c+p*d
 const l=q*ab+p*bc,r=q*bc+p*cd
 out[index]=q*l+p*r
 out[index+1]=r-l
}
function trim(a,b,c,d,out){
 sample(a,b,c,d,edge,out,0)
 sample(a,b,c,d,1-edge,out,2)
}
const axis=new Float64Array(4)
const threads=Array.from({length:56},()=>new Float64Array(6))
function payments(t){
 const phase=.26*sin(.47*t)+.095*sin(.81*t)+xx*.32-yy*.1+.44*sin(twist)
 g.scale(1.875,1.84)
 g.strokeStyle=wave
 g.lineCap='round'
 trim(-168,-68+xx*12,56+xx*14,168,axis)
 const [u,ux,v,vx]=axis
 for(let i=0;i<56;i++){
  const f=i/55,y=f*139-69,eddy=sin(t*.72+f*tau)-sin(f*tau)
  const row=threads[i]
  row[4]=y+25*cos(5*f+phase)
  row[5]=65-124*f+6*sin(phase)
  trim(row[4],y-141*cos(3*f+phase)+eddy*3+12*yy,
       -y+145*sin(5*f+phase)-eddy*3+12*yy,row[5],row)
 }
 // Only the tips turn back. Each strand keeps its own moving highlight.
 for(let i=0;i<56;i++){
  const f=i/55,z=1-2*f,w=abs(z)
  const row=threads[i],pair=threads[55-i]
  const [h,hy,j,jy]=row
  const left=(w*(row[4]+pair[4])+(1-w)*(h+pair[0]))/2
  const right=(w*(row[5]+pair[5])+(1-w)*(j+pair[2]))/2
  const x=131+37*w,bend=94*(.95*z+.05*Math.sign(z))
  const l=min(edge,(x+u)*.67/ux),r=min(edge,(x-v)*.67/vx)
  g.beginPath()
  g.moveTo(-x,left)
  g.bezierCurveTo(-x,left-bend,u-l*ux,h-l*hy,u,h)
  g.bezierCurveTo(u+middle*ux,h+middle*hy,v-middle*vx,j-middle*jy,v,j)
  g.bezierCurveTo(v+r*vx,j+r*jy,x,right+bend,x,right)
  strand(f,t,.70,.79)
 }
}
function tempo(t){
 const phase=.46*t+twist+.5*xx
 const turn=.16+.075*xx+.045*sin(t*.38)
 const horizontal=1.96*sin(turn),vertical=1.77*cos(turn)
 // Fit the projected ellipses, including a full drag at either extreme.
 const sections=[];let reach=0
 for(let i=0;i<47;i++){
  const k=i/46,cy=74*(2*k-1)
  const rx=88-(44+5*yy)*sin(PI*k)**2+15*sin(7*k+phase)
  const ry=29+2.6*sin(.62*t+PI*k),tilt=.28*sin(5*k+phase)
  const h=Math.hypot(rx*(cos(tilt)*horizontal+sin(tilt)*vertical),ry*(cos(tilt)*vertical-sin(tilt)*horizontal))
  reach=max(reach,abs(cy*vertical)+h)
  sections.push([cy,rx,ry,tilt])
 }
 const fit=min(1,201/reach)
 g.rotate(turn)
 g.scale(1.96*fit,1.77*fit)
 g.strokeStyle=yarn
 for(let i=0;i<sections.length;i++){
  g.beginPath()
  g.ellipse(0,...sections[i],0,tau)
  strand(i/46,t,.71,.75)
 }
}
const renderers=[olas,payments,tempo]
function render(i,t){
 g.resetTransform();g.clearRect(0,0,c.width,c.height)
 g.save();g.setTransform(2,0,0,2,660,440)
 renderers[i](t)
 g.restore()
}
function draw(t,dt){
 const still=motion.matches,k=still?1:1-Math.exp(-dt*7)
 xx+=(dx-xx)*k;yy+=(dy-yy)*k;twist+=(move-twist)*k
 if(still){xx=yy=twist=0}
 if(active!==chosen){
  if(!still){
   buffer.clearRect(0,0,c.width,c.height)
   buffer.drawImage(c,0,0)
   previous=active;start=t
  }
  active=chosen
 }
 render(active,still?0:t)
 if(previous===null)return
 const v=still?1:min(1,(t-start)/.42)
 if(v>=1){previous=null;return}
 const u=v*v*(3-2*v)
 g.save();g.resetTransform();g.globalCompositeOperation='destination-in'
 g.fillStyle='rgba(0,0,0,'+u+')';g.fillRect(0,0,c.width,c.height)
 g.globalCompositeOperation='lighter';g.globalAlpha=1-u;g.drawImage(scratch,0,0);g.restore()
}
const invalidate=animate(c,draw)
let followTopic=()=>{}
function setTopic(idx){
 chosen=idx
 topics.forEach((b,j)=>b.setAttribute('aria-pressed',j===idx))
 const {href,label}=topics[idx].dataset
 topicLink.href=href
 topicLink.firstElementChild.textContent=label
 invalidate()
 followTopic(href)
}
topics.forEach((button,j)=>{
 button.addEventListener('click',()=>setTopic(j))
 button.addEventListener('keydown',ev=>{
  if(!['ArrowLeft','ArrowRight'].includes(ev.key))return
  ev.preventDefault();const n=(j+(ev.key==='ArrowRight'?1:2))%3;
  topics[n].focus();setTopic(n)
 })
})
let startX=0,startAngle=0
c.onpointerdown=ev=>{
 if(motion.matches||!ev.isPrimary||ev.button!==0)return
 held=true;startX=ev.clientX;startAngle=move;c.setPointerCapture(ev.pointerId)
}
c.onpointermove=ev=>{
 if(motion.matches||!ev.isPrimary)return
 const r=c.getBoundingClientRect()
 dx=clamp(2*(ev.clientX-r.left)/r.width-1,-1,1);dy=clamp(2*(ev.clientY-r.top)/r.height-1,-1,1)
 if(held)move=startAngle+(ev.clientX-startX)*5/r.width
}
c.onpointerleave=()=>{dx=dy=0}
c.onpointerup=c.onpointercancel=c.onlostpointercapture=()=>{held=false;dx=dy=0}

;(()=>{
// Coordinates are object-space points. A change of topic never interpolates vertices.
const V=(a,b)=>a.map((v,i)=>v-b[i]), add=(a,b)=>a.map((v,i)=>v+b[i]),times=(a,t)=>a.map(v=>v*t)
const unit=a=>times(a,1/(Math.hypot(...a)||1)),cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
const rad=x=>x*PI/180
function rot([x,y,z],yaw,pitch,roll){
 const X=x*cos(yaw)-y*sin(yaw),Y=x*sin(yaw)+y*cos(yaw),Y2=Y*cos(pitch)-z*sin(pitch);
 return [X*cos(roll)-Y2*sin(roll),X*sin(roll)+Y2*cos(roll),Y*sin(pitch)+z*cos(pitch)]
}
function band(u,v){
 const w=.535*v,k=1+w*cos(u*.5);
 return [k*cos(u)-.145,k*sin(u),w*sin(u*.5)+.19*sin(u*2)]
}
function cable(spine,radius){
 return (u,v)=>{
  const o=spine(u),t=unit(V(spine(u+.0001),spine(u-.0001))),n=unit(cross(t,[.03,0,1])),b=cross(n,t)
  return add(o,add(times(n,radius*cos(v*PI)),times(b,radius*sin(v*PI))))
 }
}
const forms=[
 [band],
 [cable(u=>[.88*cos(u)-.47,.76*sin(u),.445*sin(u)],.225),
 cable(u=>[.88*cos(u)+.47,.76*sin(u),-.445*sin(u)],.225)],
 [cable(u=>[(sin(u)+2*sin(2*u))*.42,(cos(u)-2*cos(2*u))*.42,-.408*sin(3*u)],.212)],
 [cable(u=>[cos(u)*1.02,sin(u)*1.02,0],.37)],
 [cable(u=>[1.13*cos(u),.64*sin(2*u),.47*sin(u)],.235)],
 // A closed wave with four crests for model usage.
 [cable(u=>{
  const r=.97+.18*cos(4*u)
  return [r*cos(u),r*sin(u),.38*sin(4*u)]
 },.20)]
]
const poses=[[-58,52,15,1.02],[0,9,24,1],[0,0,-13,.89],[0,53,-26,1],[0,7,12,.98]]
const accents=['#00855a','#6854ab','#008082','#c76b2c','#585c50']
const geometry=new Map()
function mesh(index){
 if(geometry.has(index))return geometry.get(index)
 const isBand=index===0,U=isBand?224:196,W=isBand?14:32;
 const a=[],ii=[],da=.00005;
 for(const f of forms[index]){
  const offset=a.length/8
  for(let i=0;i<=U;i++){
   const u=tau*i/U
   for(let j=0;j<=W;j++){
    const v=j*2/W-1,p=f(u,v),n=unit(cross(V(f(u+da,v),f(u-da,v)),V(f(u,v+da),f(u,v-da))))
    a.push(...p,...n,i/U,j/W)
    if(i===U||j===W)continue
    const l=offset+i*(W+1)+j
    ii.push(l,l+1,l+W+1,l+1,l+W+2,l+W+1)
   }
  }
 }
 const data={vertices:Float32Array.from(a),indices:Uint16Array.from(ii)}
 geometry.set(index,data);return data
}
function rgb(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)}
function makeArtist(c){
 const gl=c.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true,premultipliedAlpha:false,powerPreference:'low-power'})
 if(!gl)return illustration(c)
 const vs=`#version 300 es
 layout(location=0) in vec3 p;
 layout(location=1) in vec3 n;
 layout(location=2) in vec2 uv;
 uniform mat3 basis;
 uniform vec2 projection;
 out vec3 normal;
 out vec3 point;
 out vec2 tex;
 void main(){
  point=basis*p;
  normal=basis*n;
  tex=uv;
  gl_Position=vec4(point.xy*projection,-point.z*.26,1.);
 }`;
 const fs=`#version 300 es
 precision highp float;
 in vec3 normal;
 in vec3 point;
 in vec2 tex;
 uniform vec3 ink;
 uniform float band;
 uniform float engraving;
 out vec4 pixel;
 float ridge(float z,float width){
  float aa=max(.0001,fwidth(z)*.56);
  return (1.-smoothstep(width-aa,width+aa,abs(fract(z)-.5)))*(1.-smoothstep(.44,.95,aa));
 }
 void main(){
  vec3 n=normalize(normal);
  if(n.z<0.) n=-n;
  float v=tex.y;
  vec3 L=normalize(vec3(-.44,.74,.57));
  float light=dot(n,L)*.48+.52;
  float f=pow(1.-n.z,3.);
  vec3 R=reflect(vec3(0.,0.,-1.),n);
  float reflection=1.-smoothstep(.02,.54,abs(R.y-.37*R.x-.29));
  float spec=pow(max(0.,dot(n,normalize(vec3(-.42,.51,1.)))),27.);
  float shadow=smoothstep(-.77,.52,point.z);
  vec3 base=ink*(.38+.96*light);
  vec3 mint=mix(ink,vec3(.88,1.,.945),.75);
  vec3 col=mix(base,mint,clamp(.52*reflection+.51*spec+.21*f,0.,1.));
  col*=.76+.24*shadow;
  float t=engraving>.5?(band>.5?18.:24.):(band>.5?10.:14.);
  float edge=min(v,1.-v);
  if(engraving>.5){
   vec3 paper=vec3(.988,.981,.956);
   float dark=ridge(v*t+.5,.128);
   float crossline=ridge(tex.x*44.+.5,.026);
   col=mix(mix(ink*.855,ink*1.35,light),paper,.15+.67*light);
   col=mix(col,ink*.57,max(dark,crossline*.49)*.87);
   col=mix(col,ink*.52,smoothstep(.56,.92,1.-n.z));
  } else {
   float line=ridge(v*t,.027);
   col*=1.-line*.39;
   col=mix(col,vec3(.9,1.,.95),.27*ridge(v*t-.052,.022));
   col+=.007*sin(v*t*6.283185);
  }
  if(band>.5){
   col=mix(col,ink*.35,1.-smoothstep(.005,.013,edge));
   col=mix(col,mint,.8*(1.-smoothstep(.002,.005,abs(edge-.014))));
  }
  pixel=vec4(col,1.);
 }`
 const program=gl.createProgram()
 for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
  const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader)
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
  gl.attachShader(program,shader)
 }
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 gl.useProgram(program);gl.enable(gl.DEPTH_TEST)
 const uniform=n=>gl.getUniformLocation(program,n)
 const axis=uniform('basis'),scale=uniform('projection'),tone=uniform('ink'),strip=uniform('band'),print=uniform('engraving')
 const gpu=new Map()
 const draw=(index,pose=poses[index],ink=accents[index],engraving=false)=>{
  if(!gpu.has(index)){
   const data=mesh(index),vao=gl.createVertexArray()
   gl.bindVertexArray(vao)
   gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,data.vertices,gl.STATIC_DRAW)
   for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===2?2:3,gl.FLOAT,false,32,i*12)}
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,data.indices,gl.STATIC_DRAW)
   gpu.set(index,{vao,count:data.indices.length})
  }
  const {vao,count}=gpu.get(index)
  gl.bindVertexArray(vao);gl.viewport(0,0,c.width,c.height)
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
  const [a,b,r,s]=pose,transform=v=>rot(v,rad(a),rad(b),rad(r))
  gl.uniformMatrix3fv(axis,false,[...transform([1,0,0]),...transform([0,1,0]),...transform([0,0,1])])
  gl.uniform2f(scale,s*c.height/c.width*.76,s*.76);gl.uniform3fv(tone,rgb(ink))
  gl.uniform1f(strip,index===0?1:0);gl.uniform1f(print,engraving?1:0)
  gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0)
 }
 c.dataset.renderer='webgl2'
 return draw
}
// The CPU path uses the same surfaces, with opaque strips sorted from back to front.
function illustration(c){
 const ctx=c.getContext('2d');c.dataset.renderer='canvas'
 return (index,pose=poses[index],ink=accents[index],engraving=false)=>{
  const [a,b,r,s]=pose,R=c.height*s*.38;
  const transform=p=>rot(p,rad(a),rad(b),rad(r)),faces=[],U=124,W=index===0?18:26
  const hue=rgb(ink)
  for(const fn of forms[index]){
   let prev
   for(let i=0;i<=U;i++){
    const line=Array.from({length:W+1},(_,j)=>transform(fn(i*tau/U,j*2/W-1)))
    if(prev)for(let j=0;j<W;j++){
     const x=prev[j],y=line[j],z=line[j+1],w=prev[j+1],v=unit(cross(V(x,z),V(w,y)))
     const lum=clamp(.59+Math.sign(v[2])*(v[1]*.32-v[0]*.23+v[2]*.26),.05,1)
     const color=hue.map(h=>Math.round(clamp(h*(.5+lum*.83)+(.03+lum**3*.36)*(1-h),0,1)*255))
     faces.push([x[2]+y[2]+z[2]+w[2],[x,y,z,w],'rgb('+color.join(',')+')'])
    }
    prev=line
   }
  }
  ctx.clearRect(0,0,c.width,c.height);ctx.save();ctx.translate(c.width/2,c.height/2);ctx.scale(R,-R)
  ctx.lineWidth=.85/R;ctx.lineJoin='round'
  for(const [,pts,shade] of faces.sort((a,b)=>a[0]-b[0])){
   ctx.beginPath();for(const p of pts)ctx.lineTo(p[0],p[1]);ctx.closePath()
   ctx.strokeStyle=ctx.fillStyle=shade;ctx.fill();ctx.stroke()
   ctx.beginPath();ctx.moveTo(...pts[0].slice(0,2));ctx.lineTo(...pts[1].slice(0,2));ctx.strokeStyle=engraving?'#10282095':'#f2fff990';ctx.stroke()
  }
  ctx.restore()
 }
}
const holder=$('.deck'),sheets=Array.from(holder.querySelectorAll('.sheet'))
const layer=document.createElement('canvas'),paint=makeArtist(layer)
const artwork={
 payments:   [4,[0,5,14,1.08],'#007e4d'],
 jobs:       [2,[0,0,-12,.855],'#027870'],
 adoption:   [3,[0,53,-26,1],'#ab4921'],
 identities: [0,[-56,49,10,.99],'#5e49a5'],
 developers: [1,[0,9,24,.95],'#434f4a'],
 demand:     [5,[-35,35,18,.96],'#28579a']
}
for(const card of sheets){
 const cv=card.querySelector('canvas')
 if(layer.width!==cv.width||layer.height!==cv.height){layer.width=cv.width;layer.height=cv.height}
 const [form,pose,ink]=artwork[card.dataset.art]
 paint(form,pose,ink,true)
 cv.getContext('2d').drawImage(layer,0,0)
}
const parts=Array.from(holder.querySelectorAll('.half'))
const wrap=i=>(i+sheets.length)%sheets.length
let front=0,press=null,busy=false,pending=0,finishMotion=null
const choices=Array.from(document.querySelectorAll('#explore .jump')),descriptions=Array.from(document.querySelectorAll('.caption-copy'))
const link=$('.protocol-link'),count=$('.folio-number')
function sync(){
 const card=sheets[front]
 count.textContent=String(front+1).padStart(2,'0')+' / '+String(sheets.length).padStart(2,'0')
 link.firstElementChild.textContent=card.dataset.link
 choices.forEach((choice,i)=>{
  choice.setAttribute('aria-pressed',String(i===front))
  descriptions[i].setAttribute('aria-hidden',String(i!==front))
 })
 link.href=card.dataset.href
 holder.setAttribute('aria-label','Dashboard cards, '+card.dataset.title+' ('+(front+1)+' of '+sheets.length+')')
 parts[0].setAttribute('aria-label','Previous card, '+sheets[wrap(front-1)].dataset.title)
 parts[1].setAttribute('aria-label','Next card, '+sheets[wrap(front+1)].dataset.title)
 sheets.forEach((s,i)=>s.dataset.layer=wrap(i-front))
}
function offset(dx,dy=0){
 const x=clamp(dx,-1.25,1.25),y=clamp(dy,-.06,.06)
 return 'translate3d('+(100*x)+'%,'+(100*y-abs(x)*9)+'%,0) rotate('+(-4+x*19)+'deg) rotateY('+(-x*10)+'deg)'
}
function releaseDrag(){
 if(!press)return
 const card=sheets[front];card.style.transform='';holder.removeAttribute('data-drag')
 press=null
}
function change(dir,drag=0,y=0){
 if(!dir)return
 if(busy){pending=(pending+dir)%sheets.length;return}
 const old=sheets[front],incoming=sheets[wrap(front+dir)]
 const from=getComputedStyle(old).transform,behind=getComputedStyle(incoming).transform
 if(!motion.matches){
  // The outgoing sheet changes layers too. Disable its CSS transition while
  // the keyframes own its transform, including on the way to hidden layer 5.
  old.setAttribute('data-flight','')
  holder.setAttribute('data-moving','')
 }
 releaseDrag()
 front=wrap(front+dir);sync()
 if(motion.matches)return
 const sign=-Math.sign(dir)
 descriptions[front].animate([{opacity:.35,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:225,easing:'cubic-bezier(.19,.83,.31,1)'})
 busy=true
 const duration=clamp(390-abs(drag)*230,235,390)
 const timing={duration,fill:'both',easing:'cubic-bezier(.22,.68,.26,1)'}
 const distance=abs(drag)
 const flip=old.animate([
  {transform:drag?offset(drag,y):from,zIndex:9,opacity:1},
  {transform:offset(sign*(distance+.20),y*.55),zIndex:9,opacity:.8,offset:.46},
  {transform:offset(sign*(distance+.48),-.018),zIndex:9,opacity:0}
 ],timing)
 const behindPose=dir===1?behind:'translate(-3%,1%) rotate(-7deg) scale(.96)'
 const arrive=incoming.animate([
  {transform:behindPose,zIndex:7,opacity:dir===1?1:.53},
  {transform:offset(0),zIndex:7,opacity:1}
 ],timing)
 // A single owner of completion keeps fast repeated taps in order.
 finishMotion=flip.onfinish=()=>{
  flip.onfinish=null;finishMotion=null
  flip.cancel();arrive.cancel()
  old.removeAttribute('data-flight')
  busy=false;holder.removeAttribute('data-moving')
  if(pending){const d=pending;pending=0;change(d)}
 }
}
function takeOver(){
 // A new horizontal drag takes precedence over queued taps. Merely touching
 // the card (including scrolling vertically) leaves the animation running.
 pending=0
 finishMotion?.()
}
sync()
for(const button of parts){
 button.onclick=e=>{
  if(e.detail&&button.dataset.swipe==='true'){delete button.dataset.swipe;return}
  change(+button.dataset.dir)
 }
 button.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return
  delete button.dataset.swipe
  press={x:e.clientX,y:e.clientY,id:e.pointerId,el:button,t:e.timeStamp}
  button.setPointerCapture(e.pointerId)
 }
 button.onpointermove=e=>{
  if(!press||e.pointerId!==press.id)return
  const dx=e.clientX-press.x,dy=e.clientY-press.y
  if(!press.drag&&(abs(dx)<6||abs(dx)<=abs(dy)))return
  if(!press.drag)takeOver()
  press.drag=true;holder.setAttribute('data-drag','')
  if(!motion.matches)sheets[front].style.transform=offset(dx/holder.clientWidth,dy/holder.clientHeight*.28)
 }
 button.onpointerup=e=>{
  if(!press||e.pointerId!==press.id)return
  const dx=e.clientX-press.x,dy=e.clientY-press.y
  const swift=abs(dx)>15&&abs(dx)/max(e.timeStamp-press.t,1)>.38
  if(press.drag||Math.hypot(dx,dy)>9){
   button.dataset.swipe='true'
   if((swift||abs(dx)>holder.clientWidth*.14)&&abs(dx)>abs(dy)){
    if(busy)takeOver()
    change(dx<0?1:-1,dx/holder.clientWidth,dy/holder.clientHeight*.28)
    return
   }
  }
  releaseDrag()
 }
 button.onpointercancel=button.onlostpointercapture=e=>{if(press&&e.pointerId===press.id)releaseDrag()}
}
function showCard(i){
 const forward=wrap(i-front)
 const d=forward>sheets.length/2?forward-sheets.length:forward
 if(busy){pending=d;return}
 change(d)
}
choices.forEach((el,i)=>{
 el.onclick=()=>showCard(i)
 el.onkeydown=e=>{
  const dir={ArrowLeft:-1,ArrowRight:1,Home:-i,End:sheets.length-1-i}[e.key]
  if(dir===undefined)return
  e.preventDefault();e.stopPropagation()
  const next=wrap(i+dir)
  choices[next].focus({preventScroll:true});showCard(next)
 }
})
$('.cabinet').onkeydown=e=>{
 const d={ArrowLeft:-1,ArrowRight:1}[e.key]
 if(!d)return
 e.preventDefault();if(!e.repeat)change(d)
}
motion.addEventListener('change',()=>{
 if(!motion.matches)return
 for(const s of sheets)for(const a of s.getAnimations())a.finish()
})

followTopic=href=>{
 const i=sheets.findIndex(card=>card.dataset.href===href)
 if(i<0)return
 if(busy||holder.getBoundingClientRect().top<innerHeight){showCard(i);return}
 front=i;sync()
}

})();
})()
