import { readFile } from "fs/promises";
import { fileURLToPath } from "url";
import { ImageResponse } from "next/og";

// A site-wide card should stay accurate in long-lived social caches.
export const dynamic = "force-static";
const ink = "#1c1b19", green = "#006c4c", line = "#d1d2c7";
const font = (url: URL) => readFile(fileURLToPath(url));

// The first frame of Payments (A · Open ribbon) in public/edition/home.js.
// Keep both ends open. Clip each cubic by its own parameter, never close the path.
function openRibbon(i: number) {
  const f = i / 55, y = f * 139 - 69, cut = .061 * (2 * f - 1) ** 2;
  const a = .012 + cut, b = .988 - cut;
  function trim(A: number, B: number, C: number, D: number) {
    function sample(u: number) {
      const v = 1-u, l = A*v*v + 2*B*v*u + C*u*u, r = B*v*v + 2*C*v*u + D*u*u;
      return [v*l+u*r, (b-a)*(r-l)];
    }
    const [start, left] = sample(a), [end, right] = sample(b);
    return [start, start+left, end-right, end];
  }
  const x = trim(-168, -68, 56, 168);
  const h = trim(y+25*Math.cos(5*f), y-141*Math.cos(3*f), -y+145*Math.sin(5*f), 65-124*f);
  const p = x.map((n,j) => [330+1.875*n, 220+1.84*h[j]].join(" "));
  return "M" + p[0] + " C" + p.slice(1).join(" ");
}

export async function GET() {
  const [geist, mono, denton] = await Promise.all([
    font(new URL("./Geist-640.ttf", import.meta.url)),
    font(new URL("./GeistMono-560.ttf", import.meta.url)),
    font(new URL("./Denton-Regular.ttf", import.meta.url)),
  ]);
  return new ImageResponse(
    <div style={{
      width: "100%", height: "100%", background: "#faf8f4", color: ink, display: "flex",
      flexDirection: "column", padding: "42px 60px", fontFamily: "Geist",
    }}>
      <div style={{ display: "flex", alignItems: "center", borderBottom: "2px solid " + line, paddingBottom: 26 }}>
        <svg width="40" height="40" viewBox="0 0 32 32">
          <circle cx="16" cy="16" r="15" fill="#009d6b"/>
          <path stroke="#faf8f4" strokeWidth="4" strokeLinecap="round" d="M12 13v6M20 13v6"/>
        </svg>
        <span style={{ fontSize: 36, letterSpacing: "-.05em", marginLeft: 10 }}>agenteconomy.to</span>
      </div>
      <div style={{ display: "flex", flex: 1, flexDirection: "column", justifyContent: "center" }}>
        <span style={{ fontSize: 79, letterSpacing: "-.067em", lineHeight: 1.05 }}>The agent economy</span>
        <span style={{ fontSize: 83, fontFamily: "Denton", letterSpacing: "-.022em", color: green, lineHeight: 1.12 }}>Data &amp; research</span>
      </div>
      <svg width="435" height="290" viewBox="0 0 660 440" style={{ position: "absolute", right: 27, top: 170 }}>
        {Array.from({ length: 56 }, (_,i) => {
          const light = Math.cos(2*Math.PI*i/55);
          return <path key={i} d={openRibbon(i)} fill="none" stroke={green} strokeLinecap="round" strokeWidth={1.28*(1+.1*light)} opacity={.8+.105*light}/>;
        })}
      </svg>
      <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 26, borderTop: "2px solid " + line, fontSize: 20, fontFamily: "Mono", color: "#52594e", letterSpacing: ".035em" }}>
        <span>COMMERCE &amp; PAYMENTS</span><span>AGENT SERVICES</span><span>USAGE &amp; ADOPTION</span>
      </div>
    </div>,
    {
      width: 1200, height: 630,
      fonts: [
        { name: "Geist", data: geist, weight: 600 },
        { name: "Mono", data: mono, weight: 500 },
        { name: "Denton", data: denton, weight: 400 },
      ],
    },
  );
}
