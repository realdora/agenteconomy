"use client";
import {useState} from "react";
import {Print,Cover} from "./Print";
import {lessonUrl,minutes,stamp,type Lesson} from "@/lib/learn";
export default function Library({guides,feature}:{guides:Lesson[],feature:{path:string,title:string,date:string,summary:string,headline:string[],companies:string[]}}){
  const [query,search]=useState(""), [topic,filter]=useState("All guides");
  const q=query.toLowerCase().trim();
  const topics=["All guides",...new Set(guides.map(g=>g.topic))];
  const visible=guides.filter(g=>(topic===topics[0]||topic===g.topic)&&[g.title,g.topic,g.dek,g.answer,...g.sections.flat()].join(" ").toLowerCase().includes(q));
  const showFeature=!q||[feature.title,feature.summary,"research commerce",...feature.companies].join(" ").toLowerCase().includes(q);
  return <>
    <div className="lab-head"><h1>Learn<span>.</span></h1>
      <label className="lab-search"><svg width="20" height="20" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><circle cx="9.5" cy="9.5" r="6.8"/><path d="m15 15 5 5"/></svg>
        <input type="search" aria-label="Search guides and research" placeholder="Search guides and research" value={query} onChange={e=>search(e.target.value)}/>
      </label>
    </div>
    <nav className="lab-subnav" aria-label="Overview guides">
      <a href="/stats/what-is-the-agent-economy">What is the agent economy? →</a>
      <a href="/stats/guide">Guide to the agent economy →</a>
      <a href="/agentic-commerce">Agentic commerce →</a>
    </nav>
    {showFeature&&<a href={feature.path} className="lab-feature">
      <div className="lab-plate"><Cover/></div>
      <div className="lab-feature-copy"><div className="lab-label">Original research <i/> {stamp(feature.date)}</div>
        <h2>{feature.headline[0]}<br/><em>{feature.headline[1]}</em></h2>
        <p>{feature.summary}</p>
        <strong>Read the study <span>→</span></strong>
      </div>
    </a>}
    <div className="lab-tabs" aria-label="Guide topics" role="group">{topics.map(t=><button type="button" key={t} aria-pressed={t===topic} onClick={()=>filter(t)}>{t}</button>)}
      <small aria-live="polite">{visible.length} {visible.length===1?"guide":"guides"}</small></div>
    <div className="lab-grid">{visible.map(g=><a href={lessonUrl(g)} key={g.id}>
      <div className={"lab-tile "+g.art}><Print art={g.art}/></div>
      <div><div className="lab-label">{g.topic} <i/> {minutes(g)} min read</div><h2>{g.title}</h2><p>{g.dek}</p></div>
    </a>)}</div>
    {!visible.length&&<div className="lab-empty">No guides match this search. <button onClick={()=>{search("");filter(topics[0])}}>Clear filters</button></div>}
  </>
}
