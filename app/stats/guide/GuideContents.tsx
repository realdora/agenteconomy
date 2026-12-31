"use client";

import {useEffect, useRef, useState} from "react";

type Entry = {anchor: string; label: string; topic: string};

export function GuideContents({entries}: {entries: Entry[]}) {
  const panel = useRef<HTMLDetailsElement>(null);
  const rail = useRef<HTMLElement>(null);
  const [active, setActive] = useState(entries[0].anchor);

  useEffect(() => {
    const targets = entries.map(({anchor}) => document.getElementById(anchor)).filter((el): el is HTMLElement => el !== null);
    let frame = 0;
    function update() {
      frame = 0;
      const above = targets.filter(el => el.getBoundingClientRect().top <= Math.min(150, innerHeight / 3));
      const last = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
      setActive((last ? targets : above).at(-1)?.id ?? entries[0].anchor);
    }
    function onScroll() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    update();
    window.addEventListener("scroll", onScroll, {passive: true});
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [entries]);

  useEffect(() => {
    const nav = rail.current;
    const link = nav?.querySelector<HTMLElement>("[aria-current]");
    if (!nav || !link || !nav.clientHeight || nav.matches(":focus-within")) return;
    const delta = link.getBoundingClientRect().top - nav.getBoundingClientRect().top;
    if (delta < 0 || delta + link.offsetHeight > nav.clientHeight)
      nav.scrollTop += delta - nav.clientHeight / 3;
  }, [active]);

  const items = entries.map(({anchor, label, topic}, i) =>
    <li key={anchor}>
      {topic !== entries[i-1]?.topic && <span className="sg-topic">{topic}</span>}
      <a href={"#" + anchor} aria-current={anchor === active ? "location" : undefined}
        onClick={event => {
          if (event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return;
          if (panel.current) panel.current.open = false;
        }}>
        <span>{anchor.slice(1)}</span>{label}
      </a>
    </li>);
  return <>
    <nav ref={rail} aria-label="Questions" className="sg-rail"><ol>{items}</ol></nav>
    <details className="sg-mobile" ref={panel} onKeyDown={e => {
      if (e.key === "Escape" && e.currentTarget.open) {
        e.currentTarget.open = false;
        e.currentTarget.querySelector("summary")?.focus();
      }
    }}>
      <summary>Jump to a question <span>{active.slice(1)} / {entries.length}</span></summary>
      <nav aria-label="Questions"><ol>{items}</ol></nav>
    </details>
  </>;
}
