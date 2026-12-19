"use client";

import { useState } from "react";
import { trackUsage } from "@/lib/analytics-events";

const guides = [
  {
    key: "chatgpt", name: "ChatGPT",
    help: "https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt",
    steps: ["Open Plugins in ChatGPT and choose Add custom MCP server from the + menu.", "Name it AgentEconomy, paste the URL and review the tools before connecting."],
    note: "Access depends on your plan and workspace permissions.",
  },
  {
    key: "claude", name: "Claude",
    help: "https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities",
    steps: ["In Claude, open Customize → Connectors. Choose Add → Custom → Web.", "Name it AgentEconomy, paste the URL and choose No sign in."],
    note: "Some workspaces require an administrator to add connectors.",
  },
  {
    key: "gemini", name: "Gemini",
    help: "https://support.google.com/gemini/answer/17209137",
    steps: ["On the Gemini website, open Settings → Connected Apps.", "Under Custom apps, paste the URL, choose Next and review the connection."],
    note: "Currently for US adults with an eligible personal account, English and history enabled.",
  },
] as const;
const examples = [
  "How many jobs did Virtuals agents complete in the last seven days of data? Include the dates, networks and source.",
  "What did the latest AgentEconomy monthly report find? Compare two metrics and link to the report.",
  "How widespread is UCP adoption? Show me the latest web scan, its sample size and what it measures.",
];

function Copy({ value, label, platform, kind }: {value: string; label: string; platform: string; kind: "url" | "question"}) {
  const [message,setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("Copied");
      trackUsage("ai_connect", {ae_channel:platform, action: "copy_" + kind});
    } catch { setMessage("Select the text above to copy it."); }
  }
  return <div className="ai-copy">
    <button type="button" className={"ai-copy-" + kind} onClick={copy} onBlur={()=>setMessage("")}>
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.55" aria-hidden="true">
        {message==="Copied" ? <path d="m3 10 5 5L17 5"/> : <><rect x="7" y="7" width="10" height="11" rx="1.7"/><path d="M13 5V3.8A1.8 1.8 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h1"/></>}
      </svg>{message==="Copied" ? message : label}
    </button>
    <span role="status" className={message.startsWith("Select") ? "ai-feedback" : "sr-only"}>{message}</span>
  </div>;
}

export function AssistantAccess() {
  const [selected, setSelected] = useState(0);
  const [example, setExample] = useState(0);
  const guide = guides[selected];
  const url = "https://agenteconomy.to/api/mcp?via=" + guide.key;
  function choose(index: number) {
    setSelected(index);
    trackUsage("ai_connect", {ae_channel: guides[index].key, action:"select"});
  }
  return <section className="ai-access" id="mcp" aria-labelledby="ai-title">
    <h2 id="ai-title">Connect your <em>AI assistant.</em></h2>
    <p className="ai-intro">Ask about agent payments, jobs and adoption. Get answers with dates and sources.</p>
    <div className="ai-tabs" role="tablist" aria-label="Assistant">
      {guides.map((item,i)=><button type="button" role="tab" id={"ai-"+item.key} aria-controls="ai-guide" key={item.key}
        aria-selected={selected===i} tabIndex={selected===i?0:-1} onClick={()=>choose(i)}
        onKeyDown={e=>{
          const next = ({ArrowRight:(i+1)%3, ArrowLeft:(i+2)%3, Home:0, End:2} as Record<string,number>)[e.key];
          if(typeof next!=="number")return;
          e.preventDefault();choose(next);document.getElementById("ai-"+guides[next].key)?.focus();
        }}>
        <img src={"/logos/assistants/"+item.key+".svg"} width={26} height={26} alt=""/>{item.name}
      </button>)}
    </div>
    <div className="ai-guide" role="tabpanel" aria-labelledby={"ai-"+guide.key} id="ai-guide">
      <div className="ai-setup">
        <h3>Set up {guide.name}</h3>
        <div className="ai-address"><code>{url}</code><Copy key={guide.key} label="Copy URL" value={url} platform={guide.key} kind="url"/></div>
        <ol>{guide.steps.map(step=><li key={step}>{step}</li>)}</ol>
        <p className="ai-note">{guide.note}{" "}<a href={guide.help} target="_blank" rel="noopener noreferrer"
          onClick={()=>trackUsage("ai_connect",{ae_channel:guide.key,action:"guide"})}>Official guide ↗</a></p>
      </div>
      <div className="ai-prompt">
        <div className="ai-prompt-top"><span>Try asking</span><button type="button" onClick={()=>setExample((example+1)%examples.length)} aria-label="Next question">0{example+1} / 03 <span aria-hidden="true">→</span></button></div>
        <blockquote aria-live="polite">“{examples[example]}”</blockquote>
        <Copy key={guide.key+example} label="Copy question" value={examples[example]} platform={guide.key} kind="question"/>
      </div>
    </div>
    <p className="ai-help">Read-only access · No AgentEconomy account or key needed <a href="mailto:dora@dorajiang.com">Support</a> <a href="/data/privacy">Privacy</a> <a href="/data/terms">Terms</a></p>
  </section>;
}
