import { study } from "@/lib/ucp-study";
import { HeaderSection } from "@/components/landing/HeaderSection";
import { FooterSection } from "@/components/landing/FooterSection";
import Library from "@/components/learn/Library";
import { pageMetadata, SITE_URL, safeJsonLd } from "@/lib/seo";
import { lessons, lessonUrl, research, updated } from "@/lib/learn";
import "../styles/learn.css";

export const metadata=pageMetadata("/learn","Learn about the AI agent economy | AgentEconomy","Explore AI agent data, x402 payments, online shopping and adoption with short guides, examples and original research.");
export default function Learn(){
  const {path,title,date,summary,headline}=research;
  const items=[{path:"/stats/guide",title:"The agent economy, explained"},{path:study.path,title:study.title},{path,title},...lessons.map(g=>({path:lessonUrl(g),title:g.title}))];
  const json={"@context":"https://schema.org","@type":"CollectionPage",name:metadata.title,url:SITE_URL+"/learn",dateModified:updated,
    mainEntity:{"@type":"ItemList",itemListElement:items.map((e,i)=>({"@type":"ListItem",position:i+1,name:e.title,url:SITE_URL+e.path}))}};
  return <><HeaderSection/><main className="lab" id="overview">
    <Library guides={lessons} feature={{path,title,date,summary,headline,companies:research.records.map(r=>r.company)}}/>
    <div className="lab-trail"><a href={study.path}>Original research · {study.title} →</a><a href="/research">All research →</a></div>
    <div className="lab-trail"><a href="/stats/guide">Guide to the agent economy →</a><a href="/stats">Browse statistics →</a></div>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(json)}}/>
  </main><FooterSection/></>
}
