import digits from "./month-digits.json";

// The two O's from edition/transfer-light-static.svg look in opposite directions.
// Cut the eyes out of the outline so the marks also print on plain paper.
function agent(side: "left" | "right", x: number, y: number, size: number, angle: number) {
  const scale = size / 550;
  const eye = (x: number) => `M${x} 217.5a41 41 0 0 1 82 0v99a41 41 0 0 1 -82 0Z`;
  const eyes = side === "left" ? 197 : 117;
  return (
    <path
      transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale} ${-scale}) translate(-275 -262)`}
      fill={side === "left" ? "#181e1a" : "#009d68"} fillRule="evenodd"
      d={`M0 262C0 427 109 540 275 540C440 540 550 427 550 262C550 97 440 -16 275 -16C109 -16 0 97 0 262Z${eye(eyes)}${eye(eyes + 154)}`}
    />
  );
}

// Outlines and advance widths of 0–9 from app/og.png/Denton-Regular.ttf.
// Use the same vector artwork in the browser, print layout and next/og PNG.
export function ReportArt({ month }: { month: string }) {
  const [a, b] = month.slice(5).split("").map(n => digits[Number(n)]);
  const advance = a.width + 26;
  const width = advance + b.width;
  const scale = Math.min(0.289, 282 / width);
  const left = 320 - width * scale / 2;
  const right = 640 - left;
  const baseline = 160 + 360 * scale;
  // Offset the 11° slant by half the cap height to keep the pair centered.
  const transform = `matrix(${scale} 0 ${0.19 * scale} ${-scale} ${left - 68 * scale} ${baseline})`;
  return (
    <svg width="396" height="211" viewBox="0 0 640 320" aria-hidden="true">
      <g fill="#005338" opacity="0.14">
        <ellipse cx={left - 73} cy={baseline} rx="31" ry="4.3" />
        <ellipse cx={right + 64} cy={baseline} rx="39" ry="4.3" />
      </g>
      {agent("left", left - 73, 149, 84, 12)}
      {agent("right", right + 64, baseline - 42, 84, -10)}
      <path d={`M${left - 110} 100l-10 -15m0 29 -15 -5`} fill="none" stroke="#009e66" strokeWidth="4" strokeLinecap="round" />
      <circle cx={left - 12} cy="73" r="11" fill="#009e66" />
      <g transform={transform} fill="#005338">
        <path d={a.d} />
        <path transform={`translate(${advance} 0)`} d={b.d} />
      </g>
    </svg>
  );
}

export function IssuePrint({ month }: { month: string }) {
  return <div className="engraving"><ReportArt month={month} /></div>;
}

export function ArchiveMark({ month }: { month: string }) {
  const odd = Number(month.slice(5)) % 2;
  return (
    <svg aria-hidden="true" className="archive-mark" viewBox="0 0 60 40">
      {agent("left", 15, odd ? 14 : 25, 26, 10)}
      {agent("right", 45, odd ? 25 : 14, 26, -10)}
    </svg>
  );
}
