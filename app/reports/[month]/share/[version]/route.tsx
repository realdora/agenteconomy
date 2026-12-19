import { readFile } from "node:fs/promises";
import { ImageResponse } from "next/og";
import { ReportArt } from "@/components/reports/Print";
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
      height:630, padding:"44px 58px 48px", fontFamily:"Geist" }}>
      <div style={{...row, borderBottom:"2px solid #d5dad1", paddingBottom:24}}>
        <div style={{display:"flex", alignItems:"center", fontSize:33, letterSpacing:-1.6}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"center",background:"#009e67",width:32,height:32,borderRadius:18,marginRight:10}}>
            <div style={{width:4,height:10,borderRadius:3,background:"white",marginRight:4}} />
            <div style={{width:4,height:10,borderRadius:3,background:"white"}} />
          </div>
          agenteconomy.to
        </div>
        <div style={small}>MONTHLY REPORT</div>
      </div>
      <div style={{...row,height:316}}>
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
      <div style={{...row,borderTop:"2px solid #29332d",paddingTop:38}}>
        {highlights.map((m,i)=><div key={m.label} style={{display:"flex",flexDirection:"column",width:360,
          borderLeft:i?"2px solid #d7dcd3":"none",paddingLeft:i?28:0}}>
          <div style={{fontSize:m.value.length>11?39:53,letterSpacing:-2.3}}>{m.value}</div>
          <div style={{fontSize:m.label.length>28?17:22,letterSpacing:-.45,color:muted,marginTop:6}}>{m.label}</div>
        </div>)}
      </div>
    </div>,
    { width:1200,height:630,fonts:[{name:"Geist",data:geist},{name:"Mono",data:mono},{name:"Denton",data:denton}],
      headers:{"Content-Type":"image/png","Cache-Control":"public, max-age=3600, s-maxage=86400",
        "Content-Disposition":`inline; filename="agenteconomy-${month}-ed${revision}.png"`} }
  );
}
