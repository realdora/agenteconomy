import {notFound} from "next/navigation";
import {HeaderSection} from "@/components/landing/HeaderSection";
import {FooterSection} from "@/components/landing/FooterSection";
import {CitationButton} from "@/components/CitationButton";
import {Print} from "@/components/learn/Print";
import {Metric} from "@/components/learn/Metric";
import {Quiz} from "@/components/learn/Quiz";
import {pageMetadata,SITE_URL,safeJsonLd} from "@/lib/seo";
import {lessons,lessonUrl,minutes,stamp} from "@/lib/learn";
import "../../styles/learn.css";

export const revalidate=3600;
export const dynamicParams=false;
export function generateStaticParams(){return lessons.map(g=>({slug:g.id}))}
type Params={params:Promise<{slug:string}>};
async function getLesson({params}:Params){
  const {slug}=await params;
  return lessons.find(g=>g.id===slug)??notFound()
}
export async function generateMetadata(props:Params){
  const g=await getLesson(props);
  return pageMetadata(lessonUrl(g),g.title+" | AgentEconomy",g.dek+" "+g.answer.split(". ")[0]+".")
}
export default async function Guide(props:Params){
  const g=await getLesson(props);
  const next=lessons[(lessons.indexOf(g)+1)%lessons.length],url=SITE_URL+lessonUrl(g);
  const article={"@context":"https://schema.org","@type":"Article",headline:g.title,description:g.answer,mainEntityOfPage:url,
    author:{"@type":"Organization",name:"AgentEconomy",url:SITE_URL},dateModified:g.reviewed,citation:g.sources.map(r=>new URL(r.url,SITE_URL).href)};
  const citation=`AgentEconomy. “${g.title}” Reviewed ${stamp(g.reviewed)}. ${url}`;
  return <><HeaderSection/><main id="overview" className="lab lab-story">
    <nav className="lab-bread"><a href="/learn">Learn</a><span>/</span>{g.topic}</nav>
    <div className="lab-intro"><div><h1>{g.title}</h1><p>{g.answer}</p>
      <div className="lab-label">Reviewed {stamp(g.reviewed)} <i/> {minutes(g)} min read</div></div>
      <div className={"lab-tile "+g.art}><Print art={g.art}/></div>
    </div>
    <div className="lab-columns">
      <article className="lab-prose lab-lesson">{g.sections.map(([head,body],i)=><section key={head} id={"part-"+(i+1)}><h2>{head}</h2>{body.split("\n\n").map((paragraph,j)=><p key={j}>{paragraph}</p>)}</section>)}
        {g.id === "agent-transactions" && <p>Read <a href="/research/who-checked-out">what seven company announcements reveal about who placed the order</a>.</p>}
        {g.id === "agent-adoption" && <p><a href="/research/ucp-adoption">Follow a shopping cart from Google to the store.</a></p>}
        <Quiz quiz={g.quiz}/>
        <div className="lab-sources"><h2>Sources &amp; citation</h2>{g.sources.map(r=><a key={r.url} href={r.url}>{r.name} {r.url.startsWith("/")?"→":"↗"}</a>)}
          <blockquote>{citation}</blockquote><CitationButton text={citation}/>
        </div>
      </article>
      <Metric metric={g.metric}/>
    </div>
    <div className="lab-trail"><a href="/learn">← All guides</a><a href={lessonUrl(next)}>{next.title} →</a></div>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(article)}}/>
  </main><FooterSection/></>
}
