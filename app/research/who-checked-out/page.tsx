import {HeaderSection} from "@/components/landing/HeaderSection";
import {FooterSection} from "@/components/landing/FooterSection";
import {CitationButton} from "@/components/CitationButton";
import {Cover} from "@/components/learn/Print";
import Study from "@/components/learn/Study";
import {research as s,quote,stamp} from "@/lib/learn";
import {safeJsonLd,SITE_URL,pageMetadata} from "@/lib/seo";
import {DASHBOARD_URL} from "@/lib/site-data";
import "../../styles/learn.css";
export const metadata=pageMetadata(s.path,s.title+" | AgentEconomy",s.summary);
export default function Article(){
  const url=SITE_URL+s.path;
  const cite=quote+" AgentEconomy, “"+s.title+"” "+stamp(s.date)+". "+url;
  const json={"@context":"https://schema.org","@type":"Article",headline:s.title,description:s.summary,
    mainEntityOfPage:url,dateModified:s.date,author:{"@type":"Organization",name:"AgentEconomy",url:SITE_URL},
    citation:s.records.map(r=>r.url),articleSection:"Agentic commerce"};
  const src=(id:string)=>s.records.find(r=>r.id===id)!.url;
  return <><HeaderSection/><main className="lab lab-story" id="overview">
    <nav className="lab-bread"><a href="/learn">Learn</a><span>/</span>Original research</nav>
    <div className="lab-intro lab-report">
      <div><h1>{s.headline[0]}<br/><em>{s.headline[1]}</em></h1>
        <p>Three of seven announcements describe an agent making a purchase or payment, including controlled trials. None tells us what share of orders agents complete.</p>
        <div className="lab-label">AgentEconomy <i/> {stamp(s.date)} <i/> 3 min read</div></div>
      <div className="lab-plate"><Cover/></div>
    </div>
    <Study/>
    <div className="lab-columns">
      <article className="lab-prose">
        <section><h2>Two purchases, two different roles</h2>
          <p>Imagine asking a chatbot to find a winter coat. You follow a link, pick a size and pay. Now imagine asking an assistant to book a ride. You approve the price and the assistant submits the booking. Both journeys involve AI. Only the second establishes who placed the order.</p></section>
        <section><h2>The shopping headlines measure different things</h2>
          <p><a href={src("adobe")}>Adobe</a> reported a 91% rise in visits from AI sources to US retail sites on Cyber Monday 2026 compared with the previous Cyber Monday. <a href={src("shop")}>Shopify</a> reported 6.6 times as many orders from AI channels over the entire Black Friday weekend through Cyber Monday as a year earlier.</p>
          <p>Dividing the two numbers would give a meaningless conversion rate. One measures visits on a single day, the other counts orders across four days, and they cover different stores. Neither tells us who clicked the final button.</p></section>
        <section><h2>Look for the action and the approval</h2>
          <p><a href={src("mc")}>Mastercard</a> described an agent completing a ride booking in Singapore with consumer consent. <a href={src("first")}>Visa</a> described hundreds of controlled purchases with partners. Its <a href={src("bill")}>invoice pilot with BILL and Billtrust</a> also reports agents processing approved business payments. An agent can carry out the payment while a person retains authority to approve it.</p>
          <p>We counted each announcement once. The two Visa disclosures describe different settings and may share infrastructure. A first transaction, a controlled trial and a commercial payment series cannot be combined into an industry total.</p></section>
        <section><h2>What would settle the question?</h2>
          <p>For one group of merchants over one month, count all completed orders and identify the subset an agent submitted. Record human approval separately and keep the unknowns visible. That would give a measurable share for those merchants. None of the seven reports provides both counts.</p></section>
        <section id="method"><h2>How we reviewed the evidence</h2>
          <p>We classified the seven items in our <a href="/agentic-commerce#reports">company disclosure collection</a> on December 14, 2026. They came from five companies and were published between December 2025 and December 2026. This is a selected sample of public statements. It cannot estimate market share.</p>
          <p>We looked first for a description of an agent executing a purchase or payment. Otherwise we recorded the clearest observable outcome, such as a channel referral, usage of a payment product or participation in a program. Each item gets one category. We did not independently verify individual payments.</p></section>
        <p>For more examples, see <a href="/learn/agent-transactions">a coffee purchase, a pilot and a shopping test</a>. These examples are separate from the seven announcements reviewed here. <a href="/citations">See who cites our data</a>.</p>
        <div className="lab-sources"><h2>Cite this research</h2><blockquote>{cite}</blockquote><CitationButton text={cite}/></div>
      </article>
      <aside className="lab-metric"><div className="lab-label">Weekly web scans</div><h3>What can websites do?</h3>
        <p>Compare the commerce standards detected by Cloudflare Radar.</p>
        <a href={DASHBOARD_URL+"/agentic-commerce"}>Explore &amp; embed the chart →</a>
        <a href={s.path+"/evidence.csv"} download>Download the study data ↓</a></aside>
    </div>
    <div className="lab-trail"><a href="/learn">← All guides</a><a href="/learn/agentic-commerce">What is agentic commerce? →</a></div>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(json)}}/>
  </main><FooterSection/></>
}
