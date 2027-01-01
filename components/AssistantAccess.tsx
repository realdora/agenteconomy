"use client";

import { useState } from "react";
import { CHATGPT_PLUGIN_URL } from "@/lib/site-data";
import { trackUsage } from "@/lib/analytics-events";

const guides = [
  {
    key: "chatgpt", name: "ChatGPT",
    help: "https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt",
    note: "Requires permission to add plugins in a supported ChatGPT workspace.",
    steps: ["On the web, open Plugins → + → Add custom MCP server.", "Enter AgentEconomy as the name and paste the URL. Review the permissions, then create and install the plugin."],
    usage: "Select AgentEconomy in your chat, then ask a question like this.",
  },
  {
    key: "claude", name: "Claude",
    help: "https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities",
    note: "Some workspaces require an admin to add connectors.",
    steps: ["Open Customize → Connectors → Add → Custom → Web.", "Enter AgentEconomy as the name and paste the URL. Select Continue, review the settings and choose No sign in."],
    usage: "Ask Claude directly, or start with “Use AgentEconomy” to specify the source.",
  },
  {
    key: "gemini", name: "Gemini",
    help: "https://support.google.com/gemini/answer/17209137",
    note: "For US adults using a personal account in English with History on.",
    steps: ["On the Gemini website, open Settings → Connected Apps.", "Paste the URL under Custom apps. Select Next and follow the prompts to connect."],
    usage: "To use AgentEconomy for a question, type @ and select it from your connected apps.",
  },
] as const;
const examples = [
  "How many jobs did Virtuals agents complete in the last seven days? Cite the dates and source.",
  "What stood out in the latest monthly report? Give me two numbers and a link.",
  "How many sites showed signs of UCP in the latest scan? Include the date and sample size.",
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
  const setup = (
    <>
      <div className="ai-setup-heading">
        <h3>{guide.key === "chatgpt" ? "Custom server" : "One-time setup"}</h3>
        <a href={guide.help} target="_blank" rel="noopener noreferrer"
          onClick={()=>trackUsage("ai_connect",{ae_channel:guide.key,action:"guide"})}>
          {guide.name} guide <span aria-hidden="true">↗</span>
        </a>
      </div>
      <p className="ai-note">{guide.note}</p>
      <div className="ai-address"><code>{url}</code><Copy key={guide.key} label="Copy URL" value={url} platform={guide.key} kind="url"/></div>
      <ol>{guide.steps.map(step=><li key={step}>{step}</li>)}</ol>
    </>
  );
  return <section className="ai-access" id="mcp" aria-labelledby="ai-title">
    <h2 id="ai-title">Connect your <em>AI assistant.</em></h2>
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
        {guide.key === "chatgpt" ? (
          <>
            <h3>AgentEconomy for ChatGPT</h3>
            <p className="ai-intro">Look up agent payments, completed jobs and adoption. See when each figure was measured and follow the link to its source.</p>
            <a className="ai-open" href={CHATGPT_PLUGIN_URL} target="_blank" rel="noopener noreferrer"
              onClick={()=>trackUsage("ai_connect",{ae_channel:guide.key,action:"open_plugin"})}>
              Open in ChatGPT
              <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11"/></svg>
            </a>
            <details className="ai-manual">
              <summary>Manual MCP setup</summary>
              {setup}
            </details>
          </>
        ) : setup}
      </div>
      <div className="ai-prompt">
        <div className="ai-prompt-top"><span>{guide.key === "chatgpt" ? "Try a question" : "In the chat"}</span><button type="button" onClick={()=>setExample((example+1)%examples.length)} aria-label="Next question">0{example+1} / 0{examples.length} <span aria-hidden="true">→</span></button></div>
        <p className="ai-usage">{guide.usage}</p>
        <blockquote aria-live="polite">“{examples[example]}”</blockquote>
        <Copy key={guide.key+example} label="Copy question" value={examples[example]} platform={guide.key} kind="question"/>
      </div>
    </div>
  </section>;
}
