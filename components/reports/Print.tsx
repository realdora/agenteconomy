// The month is the only changing cover element. These lines have no data scale.
export function IssuePrint({ month }: { month: string }) {
  return (
    <div className="engraving" aria-hidden="true">
      <svg viewBox="0 0 640 340" preserveAspectRatio="none" fill="none" stroke="currentColor">
        {Array.from({ length: 16 }, (_, i) => {
          const t = i / 15;
          return (
            <path key={i} strokeWidth="1.25" d={
              `M-18 ${180 + 129*t} C142 ${49 + 104*t} 251 ${361 - 38*t} 414 ${270 - 57*t} S557 ${71 + 45*t} 655 ${50 + 118*t}`
            } />
          );
        })}
      </svg>
      <svg viewBox="0 0 640 340" className="cover-number" fill="currentColor">
        <text x="316" y="218" textAnchor="middle">{month.slice(5)}</text>
      </svg>
    </div>
  );
}

// Alternating half waves join on a shared tangent down the archive margin.
export function ArchiveRibbon({ index }: { index: number }) {
  const sign = index % 2 ? -1 : 1;
  return (
    <svg aria-hidden="true" className="archive-ribbon" viewBox="0 0 60 100" preserveAspectRatio="none" fill="none" stroke="currentColor">
      {Array.from({ length: 8 }, (_, i) => {
        const x = 30 + sign * (9 + i * 3.12);
        return <path key={i} strokeWidth="1.1" d={`M30 0 C${x} 33.333 ${x} 66.667 30 100`} />;
      })}
    </svg>
  );
}
