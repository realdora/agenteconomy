// Two editorial prints. The orbit and the agent's eyes tie both subjects
// to the wordmark. These illustrations are decorative, not data plots.
const steps = (n: number) => Array.from({ length: n }, (_, i) => i);

function Mark({ ink, paper }: { ink: string; paper: string }) {
  return <g>
    <circle r="27" fill={ink} />
    <path d="M-7 -5v10M7 -5v10" stroke={paper} strokeWidth="6.8" strokeLinecap="round" />
  </g>;
}

function Paper({ id, tint, line }: { id: string; tint: string; line: string }) {
  return <>
    <defs>
      <pattern id={id} width="12" height="12" patternUnits="userSpaceOnUse">
        <circle cx="6" cy="6" r=".8" fill={line} opacity=".35" />
      </pattern>
      {id === "pay-print" && <pattern id="pay-print-shade" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
        <path d="M0 0v4" stroke={line} strokeWidth="1.6" />
      </pattern>}
    </defs>
    <path fill={tint} d="M0 0h640v280H0z" />
    <path fill={"url(#" + id + ")"} d="M0 0h640v280H0z" />
  </>;
}

function Spark({ x, y, size }: { x: number; y: number; size: number }) {
  return <path fill="currentColor" transform={`translate(${x} ${y}) scale(${size / 20})`}
    d="M0-20C2-4 3-2 17 0 3 2 2 4 0 20-2 4-3 2-17 0-3-2-2-4 0-20Z" />;
}

export function WebCover() {
  const ink = "#003c30", mint = "#9ce3b9", lime = "#d9fc91";
  return (
    <svg viewBox="0 0 640 280" fill="none" aria-hidden="true" color={lime}>
      <Paper id="web-print" tint="#00513f" line={mint} />
      <path d="M-244 0a244 62 0 0 1 488 0" transform="translate(314 141) rotate(-16)"
        stroke={mint} strokeWidth="1.3" strokeDasharray="5 6" />
      <g transform="translate(280 140) rotate(19)">
        <circle cx="5" cy="3" r="115" fill={ink} />
        <circle r="115" fill={mint} />
        <g stroke={ink} strokeWidth="1.35">
          {steps(17).map(i => {
            const x = 115 * Math.sin((i - 8) * Math.PI / 16);
            return <path key={i} d={`M0 -115A${Math.abs(x)} 115 0 0 ${x>0?1:0} 0 115`} />;
          })}
          {steps(17).map(i => {
            const t = (i - 8) * Math.PI / 18;
            const y = 115 * Math.sin(t), w = 115 * Math.cos(t);
            return <path key={i} d={`M${-w} ${y}q${w} ${w * .32} ${2 * w} 0`} />;
          })}
        </g>
        <circle r="115" stroke={ink} strokeWidth="2" />
      </g>
      <g stroke={ink} strokeWidth="2">
        <g transform="translate(314 141) rotate(-16)">
          <path d="M-244 0a244 62 0 0 0 488 0" strokeWidth="4.6" />
          <path d="M-244 0a244 62 0 0 0 488 0" stroke={lime} strokeWidth="2.2" />
          <circle cx="-163" cy="46" r="7" fill={lime} />
        </g>
        <circle cx="221" cy="62" r="5" fill="#fffdf3" />
        <circle cx="460" cy="46" r="6" fill={mint} />
      </g>
      <g className="study-lens">
        <g transform="translate(359 120) rotate(39)" stroke={ink} strokeWidth="2.6">
          <path fill={mint} d="M69 -9h39V9H69z" />
          <rect x="94" y="-16" width="100" height="36" rx="11" fill={ink} />
          <rect x="93" y="-19" width="100" height="34" rx="10" fill={lime} />
          <path d="M105 7h85" strokeDasharray="1 3" strokeWidth="6" />
          <path d="M106 -19v34m6 -34v34" />
        </g>
        <circle cx="363" cy="125" r="78" fill={ink} />
        <g transform="translate(359 120)">
          <circle r="78" fill="#fffce8" stroke={ink} strokeWidth="3" />
          <circle r="68" fill={lime} stroke={ink} strokeWidth="2.4" />
          <path d="M-56 -12a58 58 0 0 1 43-44" stroke="#fffef0" strokeWidth="6" strokeLinecap="round" />
          <g transform="scale(1.34)"><Mark ink={ink} paper={lime} /></g>
        </g>
      </g>
      <Spark x={113} y={104} size={16} /><Spark x={131} y={85} size={7} />
      <Spark x={514} y={161} size={13} />
    </svg>
  );
}

export function CheckoutCover() {
  const ink = "#632b1f", paper = "#fff8db", peach = "#ffc895";
  const slip = "M-71 -105h142v210" + "l-7.1 -6 -7.1 6".repeat(10) + "Z";
  return (
    <svg viewBox="0 0 640 280" fill="none" aria-hidden="true" color={ink}>
      <Paper id="pay-print" tint={peach} line={ink} />
      <ellipse cx="329" cy="146" rx="243" ry="69" transform="rotate(13 329 146)"
        stroke={ink} strokeWidth="1.2" strokeDasharray="5 6" opacity=".8" />
      <g className="study-card">
        <g transform="translate(273 150) rotate(-17)" stroke={ink} strokeWidth="2.6">
          <rect x="-116" y="-68" width="247" height="156" rx="18" fill={ink} />
          <rect x="-121" y="-77" width="247" height="156" rx="18" fill="#fa885e" />
          <path d="M-120 10C-43 47-5-7 121-10v71q0 17-17 17H-102q-18 0-18-17z"
            stroke="none" fill="url(#pay-print-shade)" opacity=".85" />
          <g strokeWidth="1.9" transform="translate(-96 -38)">
            <rect width="43" height="32" fill="#ffda75" rx="7" />
            <path d="M15 0v32M28 0v32M0 10h15m13 0h15M0 22h15m13 0h15" />
            <rect x="12" y="7" width="19" height="18" fill="#ffda75" rx="5" />
          </g>
          <path d="M-35-27q5 5 0 10m5-15q9 10 0 20m5-25q13 15 0 30" strokeWidth="2.2" strokeLinecap="round"/>
          <path d="M-97 22h28m11 0h28m11 0h28m11 0h28" strokeWidth="6" />
          <path d="M-97 51h71" strokeWidth="3.5" />
        </g>
      </g>
      <g className="study-slip">
        <g transform="translate(384 134) rotate(12)" stroke={ink} strokeLinejoin="round">
          <path d={slip} fill={ink} strokeWidth="3" transform="translate(5 6)" />
          <path d={slip} fill={paper} strokeWidth="2.7" />
          <g transform="translate(0 -61)" stroke="none"><Mark ink={ink} paper={paper} /></g>
          <path d="M-54-21H54M-54 32H54" strokeDasharray="4 4" strokeWidth="1.6" />
          <path d="M-51 -6h55m26 0h21M-51 8h39m42 0h21M-51 21h48m33 0h21" strokeWidth="3" />
          <g transform="translate(-50 49)">
            {steps(32).map(i => <path key={i} d={`M${i * 3.2} 0v28`} strokeWidth={[1.3,2.7,1,1.8,1,2.9,2][i%7]} />)}
          </g>
        </g>
      </g>
      <g stroke={ink} transform="translate(450 172)">
        <circle r="33" cx="2" cy="4" fill={ink}/>
        <circle r="33" fill="#ffdf72" strokeWidth="2.6"/>
        <path d="m-13 0 9 10 18-21" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/>
      </g>
      <Spark x={134} y={78} size={15}/><Spark x={493} y={80} size={16}/><Spark x={516} y={65} size={8}/>
      <circle cx="541" cy="224" r="5" stroke={ink} strokeWidth="2" fill={paper}/>
    </svg>
  );
}
