import { readFile } from "node:fs/promises";
import { ImageResponse } from "next/og";
import { getReportCatalog } from "@/lib/report-catalog";
import { isClosedMonth, isValidYm } from "@/lib/report-data";
import { shareDetails } from "@/lib/report-share";

const ink = "#1c1b18";
const green = "#006344";
const muted = "#50594f";
const small = { display:"flex", fontFamily:"Mono", fontSize:19, letterSpacing:1, color:muted };
const row = { display:"flex", alignItems:"center", justifyContent:"space-between" } as const;

export async function GET(_: Request, { params }: { params: Promise<{ month: string; version: string }> }) {
  const { month, version } = await params;
  const match = /^([1-9]\d{0,7})\.png$/.exec(version);
  if (!match || !isValidYm(month) || month < "2026-06" || !isClosedMonth(month, new Date())) {
    return new Response(null, { status: 404 });
  }
  const catalog = await getReportCatalog();
  const edition = catalog.reports[month]?.revisions.find(e => e.revision === Number(match[1]));
  if (!edition) return new Response(null, { status: 404 });
  const { highlights, revision, name } = shareDetails(edition);
  const [geist, mono, denton] = await Promise.all([
    readFile(new URL("../../../../og.png/Geist-640.ttf", import.meta.url)),
    readFile(new URL("../../../../og.png/GeistMono-430.ttf", import.meta.url)),
    readFile(new URL("../../../../og.png/Denton-Regular.ttf", import.meta.url)),
  ]);
  const [word, year] = name.split(" ");
  return new ImageResponse(
    <div style={{ display:"flex", flexDirection:"column", color:ink, background:"#faf8f4", width:1200,
      height:630, padding:"40px 58px 36px", fontFamily:"Geist" }}>
      <div style={{...row, borderBottom:"2px solid #d5dad1", paddingBottom:24}}>
        <div style={{display:"flex", alignItems:"center", fontSize:33, letterSpacing:-1.6}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"center",background:"#009e67",width:32,height:32,borderRadius:18,marginRight:10}}>
            <div style={{width:4,height:10,borderRadius:3,background:"white",marginRight:4}} />
            <div style={{width:4,height:10,borderRadius:3,background:"white"}} />
          </div>
          agenteconomy.to
        </div>
        <div style={small}>MONTHLY REPORT · EDITION {String(revision).padStart(2,"0")}</div>
      </div>
      <div style={{...row,height:286}}>
        <div style={{display:"flex",flexDirection:"column"}}>
          <div style={{fontSize:34,letterSpacing:-1.4,color:green}}>State of the Agent Economy</div>
          <div style={{display:"flex",fontSize:word.length>8 ? 77 : 87,letterSpacing:-5,marginTop:4,alignItems:"baseline"}}>
            {word}<div style={{fontFamily:"Denton",color:green,marginLeft:19}}>{year}</div>
          </div>
        </div>
        <div style={{display:"flex",position:"relative",background:"#e1eee4",width:396,height:211,borderRadius:14,overflow:"hidden"}}>
          <svg width="396" height="211" viewBox="0 0 640 340" fill="none" style={{position:"absolute",left:0,top:0}}>
            {Array.from({ length:16 },(_,i)=>{
              const t=i/15;
              return <path key={i} stroke="#25805d" strokeWidth="1.5" d={`M-18 ${180+129*t} C142 ${49+104*t} 251 ${361-38*t} 414 ${270-57*t} S557 ${71+45*t} 655 ${50+118*t}`} />;
            })}
          </svg>
          <div style={{position:"absolute",top:1,left:0,width:396,display:"flex",justifyContent:"center",
            fontFamily:"Denton",fontSize:138,letterSpacing:-6,color:green,transform:"skewX(-11deg)"}}>{month.slice(5)}</div>
        </div>
      </div>
      <div style={{...row,borderTop:"2px solid #29332d",paddingTop:28}}>
        {highlights.map((m,i)=><div key={m.label} style={{display:"flex",flexDirection:"column",width:360,
          borderLeft:i?"2px solid #d7dcd3":"none",paddingLeft:i?28:0}}>
          <div style={{fontSize:m.value.length>11?39:51,letterSpacing:-2.3}}>{m.value}</div>
          <div style={{fontSize:m.label.length>28?17:21,letterSpacing:-.45,color:muted,marginTop:6}}>{m.label}</div>
        </div>)}
      </div>
      <div style={{...row,...small,marginTop:"auto",paddingTop:19,borderTop:"2px solid #d5dad1"}}>
        <div style={{display:"flex",color:green}}>agenteconomy.to/reports/{month}</div>
        <div>On-chain observations · UTC</div>
      </div>
    </div>,
    { width:1200,height:630,fonts:[{name:"Geist",data:geist},{name:"Mono",data:mono},{name:"Denton",data:denton}],
      headers:{"Content-Type":"image/png","Cache-Control":"public, max-age=3600, s-maxage=86400",
        "Content-Disposition":`inline; filename="agenteconomy-${month}-ed${revision}.png"`} }
  );
}
