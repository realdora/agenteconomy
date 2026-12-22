export function ReadingArrow({ diagonal = false }: { diagonal?: boolean }) {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none"
      stroke="currentColor" strokeWidth="1.55">
      <path d={diagonal ? "M4 16 16 4M5 4h11v11" : "M2 10h15m-6-6 6 6-6 6"} />
    </svg>
  );
}

export function ReadingHeader({ title, link, href, id }: {
  title: string; link: string; href: string; id: string;
}) {
  return <div className="heading">
    <h2 id={id}>{title}<span>.</span></h2>
    <a className="plain" href={href}>{link}<ReadingArrow /></a>
  </div>;
}
