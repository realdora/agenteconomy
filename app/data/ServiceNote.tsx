import { HeaderSection } from "@/components/landing/HeaderSection";
import { FooterSection } from "@/components/landing/FooterSection";
import type { ReactNode } from "react";

export function ServiceNote({title,children}:{title:string;children:ReactNode}) {
  return <>
    <HeaderSection />
    <main id="overview" className="ae-route-page reading service-note">
      <div className="ae-route-kicker">AgentEconomy / Data services</div>
      <div className="ae-route-hero"><h1>{title}</h1></div>
      {children}
      <h2>Contact</h2>
      <p>Email <a href="mailto:dora@dorajiang.com">dora@dorajiang.com</a> about privacy, security or support. For public data corrections, use <a href="https://github.com/realdora/agenteconomy/issues">GitHub Issues</a>. Never post private information, access keys or personal details in public issues.</p>
      <p><a href="/data#mcp">Back to assistant setup</a> · <a href="/data/privacy">Privacy</a> · <a href="/data/terms">Terms</a></p>
    </main>
    <FooterSection />
  </>;
}
