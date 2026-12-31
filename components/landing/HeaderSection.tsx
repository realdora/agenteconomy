"use client";
import { DASHBOARD_URL } from "@/lib/site-data";

import { usePathname } from "next/navigation";
import { Menu } from "./Menu";

function MainNav(){
  const path = usePathname();
  const active = (href: string) => path === href ? "page" : path.startsWith(href + "/") ? "location" : undefined;
  return (<nav aria-label="Main">
      <a href="/research" aria-current={active("/research")}>Research</a>
      <a href="/agentic-commerce" aria-current={active("/agentic-commerce")}>Commerce</a>
      <a href="/reports" aria-current={active("/reports")}>Reports</a>
      <a href="/stats" aria-current={active("/stats")}>Stats</a>
      <a href="/learn" aria-current={active("/learn")}>Learn</a>
      <a href="/data" aria-current={active("/data")}>Data API</a>
      <a href="/about" aria-current={active("/about")}>About</a>
      <button type="button" data-updates aria-expanded="false" aria-controls="whats-new">What’s new</button>
    </nav>);
}

export function HeaderSection(){
  return <div className="edition site-header">
    <a className="skip-index" href="#overview">Skip to content</a>
    <header className="masthead wrap">
      <a className="wordmark" href="/" aria-label="Agent Economy home"><picture><source media="(prefers-reduced-motion: reduce)" srcSet="/edition/transfer-light-static.svg"/><img src="/edition/transfer-light.svg" alt="agenteconomy.to" width="1000" height="156"/></picture></a>
      <MainNav />
      <a className="open" href={DASHBOARD_URL}>Dashboard <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11"></path></svg></a>
      <button type="button" className="theme-quick" data-theme-toggle>
        <span className="to-dark">Switch to dark mode</span>
        <span className="to-light">Switch to light mode</span>
        <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path className="to-dark" d="M20.5 14.4A9 9 0 0 1 9.6 3.5a8.8 8.8 0 1 0 10.9 10.9Z" />
          <path className="to-light" d="M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
        </svg>
      </button>
      <Menu><MainNav /></Menu>
    </header>
  </div>;
}
