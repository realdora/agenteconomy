import { ReportArt } from "./Print";

type Highlight = { label: string; value: string };
type Feature = { statement: string; metrics: (Highlight & { change: string; detail: string })[] };
type Card = { month: string; name: string; highlights: Highlight[]; feature: Feature | null };

const ink = "#1c1b18";
const green = "#006344";
const muted = "#50594f";
const small = { display:"flex", fontFamily:"Mono", fontSize:19, letterSpacing:1, color:muted };
const row = { display:"flex", alignItems:"center", justifyContent:"space-between" } as const;

function InsightPanel({ feature }: { feature: Feature }) {
  return (
    <div style={{ display:"flex", flexDirection:"column", borderTop:"2px solid #29332d" }}>
      <div style={{ ...row, padding:"22px 0 23px" }}>
        {feature.metrics.map((m, i) => (
          <div key={m.label} style={{ display:"flex", flexDirection:"column", width:feature.metrics.length === 2 ? 540 : 360,
            borderLeft:i ? "2px solid #d7dcd3" : "none", paddingLeft:i ? 28 : 0 }}>
            <div style={{ fontSize:m.value.length > 9 ? 46 : 56, letterSpacing:-2.5 }}>{m.value}</div>
            <div style={{ fontSize:23, letterSpacing:-.6, marginTop:3 }}>{m.label}</div>
            <div style={{ display:"flex", fontSize:21, color:muted, letterSpacing:-.4, marginTop:9 }}>
              {m.change && <span style={{color:m.change.startsWith("−") ? "#ad452f" : green, marginRight:7}}>{m.change}</span>}
              {m.detail}
            </div>
          </div>
        ))}
      </div>
      <div style={{ display:"flex", alignItems:"center", paddingTop:20, borderTop:"2px solid #d5dad1" }}>
        <div style={{ ...small, color:green, marginRight:25 }}>INSIGHT</div>
        <div style={{ fontSize:feature.statement.length > 74 ? 23 : 27, letterSpacing:-.7 }}>{feature.statement}</div>
      </div>
    </div>
  );
}

// Render the same artwork for the Next.js route and the private review email.
export function ShareImage({ month, name, highlights, feature }: Card) {
  const [word, year] = name.split(" ");
  return (
    <div style={{ display:"flex", flexDirection:"column", color:ink, background:"#faf8f4", width:1200,
      height:630, padding:feature ? "30px 58px" : "44px 58px 48px", fontFamily:"Geist" }}>
      <div style={{...row, borderBottom:"2px solid #d5dad1", paddingBottom:feature ? 18 : 24}}>
        <div style={{display:"flex", alignItems:"center", fontSize:33, letterSpacing:-1.6}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"center",background:"#009e67",width:32,height:32,borderRadius:18,marginRight:10}}>
            <div style={{width:4,height:10,borderRadius:3,background:"white",marginRight:4}} />
            <div style={{width:4,height:10,borderRadius:3,background:"white"}} />
          </div>
          agenteconomy.to
        </div>
        <div style={small}>MONTHLY REPORT</div>
      </div>
      <div style={{...row,height:feature ? 264 : 316}}>
        <div style={{display:"flex",flexDirection:"column"}}>
          <div style={{fontSize:34,letterSpacing:-1.4,color:green}}>State of the Agent Economy</div>
          <div style={{display:"flex",fontSize:word.length>8 ? 77 : 87,letterSpacing:-5,marginTop:4,alignItems:"baseline"}}>
            {word}<div style={{fontFamily:"Denton",color:green,marginLeft:19}}>{year}</div>
          </div>
        </div>
        <div style={{display:"flex",position:"relative",background:"#e1eee4",width:396,height:211,borderRadius:14,overflow:"hidden"}}>
          <ReportArt month={month} />
        </div>
      </div>
      {feature ? <InsightPanel feature={feature} /> :
      <div style={{...row,borderTop:"2px solid #29332d",paddingTop:38}}>
        {highlights.map((m,i)=><div key={m.label} style={{display:"flex",flexDirection:"column",width:360,
          borderLeft:i?"2px solid #d7dcd3":"none",paddingLeft:i?28:0}}>
          <div style={{fontSize:m.value.length>11?39:53,letterSpacing:-2.3}}>{m.value}</div>
          <div style={{fontSize:m.label.length>28?17:22,letterSpacing:-.45,color:muted,marginTop:6}}>{m.label}</div>
        </div>)}
      </div>}
    </div>
  );
}
