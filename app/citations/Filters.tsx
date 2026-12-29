"use client";

import { useEffect, useState, type ReactNode } from "react";

type Group = { id: string; name: string; short: string; count: number; section: ReactNode };

export function Filters({groups}: {groups: Group[]}) {
  const [selected, setSelected] = useState("all");
  const choices = [
    {id: "all", name: "All sources", short: "All", count: groups.reduce((n, g) => n + g.count, 0)},
    ...groups,
  ];

  useEffect(() => {
    // Preserve category links, individual source anchors and browser history.
    function sync() {
      const hash = window.location.hash.slice(1);
      const group = groups.find(g => g.id === hash);
      setSelected(group?.id ?? "all");
      if (hash && !group) requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView());
    }
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, [groups]);

  return <>
    <nav className="ref-index" aria-label="Citation categories">
      {choices.map(({id, name, short, count}) =>
        <a key={id} href={"#" + id} aria-current={selected === id ? "true" : undefined}
           aria-label={name + ", " + count + " sources"}
           onClick={event => {
             if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button !== 0) return;
             event.preventDefault();
             if (id === selected) return;
             window.history.pushState(null, "", id === "all" ? location.pathname + location.search : "#" + id);
             setSelected(id);
           }}>
          <span className="ref-wide">{name}</span><span className="ref-short">{short}</span>
          <span className="ref-count">{count}</span>
        </a>)}
    </nav>
    <div id="all">
      {groups.map(g => <div key={g.id} hidden={selected !== "all" && selected !== g.id}>{g.section}</div>)}
    </div>
  </>;
}
