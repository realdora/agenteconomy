import { ServiceNote } from "../ServiceNote";
import { pageMetadata } from "@/lib/seo";

export const metadata = { ...pageMetadata("/data/privacy","Data services privacy | AgentEconomy","How the AgentEconomy MCP server, public data feeds and setup page use information."), robots:{index:false,follow:true} };

export default function DataPrivacy(){
  return <ServiceNote title="Data services privacy">
    <p>This notice covers the public data feeds, the read-only MCP service and the assistant setup page at agenteconomy.to.</p>
    <h2>When you ask a question</h2>
    <p>Your assistant chooses what to send. The service processes a tool name and fields such as the month, statistic or protocol you requested to return public data. It requires no sign-in. Please keep private data out of requests. The assistant provider handles your conversation under its own policies.</p>
    <h2>What we count</h2>
    <p>When usage measurement is enabled, our application sends the tool name, setup channel and a success or error flag to Cloudflare Analytics Engine. It timestamps the event and keeps it for three months. We use counts to understand demand and diagnose errors. These counters contain no prompts, arguments, responses, raw user agents, IP addresses, cookies or account identifiers. The channel describes the link used, so it cannot identify a person or prove which app made the call.</p>
    <h2>Hosting and website analytics</h2>
    <p>Vercel handles network requests and may process connection and request metadata for delivery, security and diagnostics. The website uses Google Analytics and Vercel analytics where enabled. Setup actions such as choosing an assistant or copying an address can be measured separately from tool calls. The website sends a category for a copy action, never your clipboard contents.</p>
    <p>See <a href="https://vercel.com/legal/privacy-policy">Vercel</a>, <a href="https://www.cloudflare.com/privacypolicy/">Cloudflare</a> and <a href="https://policies.google.com/privacy">Google</a> for their data practices. You can contact us to ask about data access, deletion or a correction. The tool counters have no user identifier for locating an individual record.</p>
  </ServiceNote>;
}
