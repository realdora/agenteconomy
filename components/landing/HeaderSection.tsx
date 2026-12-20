"use client";
import { DASHBOARD_URL } from "@/lib/site-data";

import { usePathname } from "next/navigation";
import { Menu } from "./Menu";

function MainNav(){
  const path = usePathname();
  const active = (href: string) => path === href ? "page" : path.startsWith(href + "/") ? "location" : undefined;
  return (<nav aria-label="Main">
      <a href="/#sources" aria-current={active("/#sources")}>Sources</a>
      <a href="/stats" aria-current={active("/stats")}>Stats</a>
      <a href="/research" aria-current={active("/research")}>Research</a>
      <a href="/learn" aria-current={active("/learn")}>Learn</a>
      <a href="/reports" aria-current={active("/reports")}>Reports</a>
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
      <a className="open" href={DASHBOARD_URL}>Dashboard <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11"></path></svg></a><Menu><MainNav /></Menu></header>
  </div>;
}
