import "./print.css";

// Line illustrations in the same print vocabulary as the homepage.
const lines=(n:number)=>Array.from({length:n},(_,i)=>i);
export function Print({art}:{art:string}){
  return <svg viewBox="0 0 220 160" fill="none" stroke="currentColor" strokeWidth=".85" aria-hidden="true">
    {art==="identity" && lines(26).map(i=><rect key={i} x="66" y="23" width="88" height="114" rx="26" transform={`rotate(${i*3.1-40} 110 80)`}/>)}
    {art==="loop" && lines(32).map(i=><ellipse key={i} cx="110" cy="80" rx="77" ry="35" transform={`rotate(${i*5.625} 110 80) scale(1 .81) translate(0 19)`}/>)}
    {art==="bag" && lines(19).map(i=><g key={i} transform={`translate(${i*1.6-14} ${i*-.85+8})`}><path d="M66 54 L152 54 L164 129 L55 129 Z"/><path d="M86 63V49a24 24 0 0 1 48 0v14"/></g>)}
    {art==="wave" && lines(34).map(i=><path key={i} d={`M-12 ${102-i*1.2}C52 ${-93+i*4} 150 ${270-i*4} 232 ${54+i*1.2}`}/>)}
    {art==="globe" && <g transform="rotate(-27 110 80)">{lines(15).map(i=><ellipse key={i} cx="110" cy="80" rx={2+i*4} ry="58"/>)}{lines(15).map(i=><ellipse key={i} cx="110" cy="80" ry={2+i*4} rx="58"/>)}</g>}
    {art==="layers" && lines(24).map(i=><path key={i} transform={`translate(0 ${i*2.7})`} d="M110 17 186 48 110 80 34 48Z"/>)}
  </svg>
}

export function Cover({compact = false}: {compact?: boolean}){
  return <svg viewBox={compact ? "134 0 345 307" : "0 0 600 338"} fill="none" aria-hidden="true" className="lab-cover">
    <g stroke="currentColor" strokeWidth="1.15">
      {lines(52).map(i=>{
        const f=i/51;
        const x=172+f*97,y=114-f*42;
        return <g key={i}>
          <path d={`M${x} ${y}l177 24 9 152 -207 -27z`} opacity={.48+f*.42}/>
          <path d={`M${x+48} ${y+15} v-34 c0 -76 86 -65 86 12 v32`} opacity={.5+f*.4}/>
        </g>
      })}
    </g>
    <g transform="translate(173 114) skewY(7.5)">
      <path d="M0 0h176l10 153H-21Z" fill="#005e43" stroke="currentColor" strokeWidth="2"/>
      <path d="M48 13v-34c0-76 86-76 86 0v34" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
      <g transform="translate(79 75)"><circle r="30" fill="currentColor"/><path d="M-9-5v11m18-11v11" stroke="#005e43" strokeWidth="8" strokeLinecap="round"/></g>
    </g>
    <g transform="translate(404 164) rotate(9)">
      <path d="M0 0 67 63 38 66 53 99 32 109 16 75 -5 94Z" fill="#e1f9b9" stroke="#005e43" strokeWidth="4" strokeLinejoin="round"/>
      <path d="M-20 1h-17m20-20-13-13M1-21v-18" stroke="#e1f9b9" strokeWidth="3" strokeLinecap="round"/>
    </g>
  </svg>
}
