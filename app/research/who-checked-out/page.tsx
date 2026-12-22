import { HeaderSection } from "@/components/landing/HeaderSection";
import { FooterSection } from "@/components/landing/FooterSection";
import { CitationButton } from "@/components/CitationButton";
import Study from "@/components/learn/Study";
import { research as s, quote, stamp } from "@/lib/learn";
import { safeJsonLd, SITE_URL, pageMetadata } from "@/lib/seo";
import { compilation, usage } from "@/lib/dataset-rights";
import { before, after, september, shop, ordersIndex, premium, gap, conversionPoints, spendPoints,
  screening, comparisonMultiple, minimumComparisonOnly, researchSurvey, tasks, alexaSource,
  interactionGrowth, septemberSource, comparisonPaper } from "@/lib/checkout-analysis";
import "../../styles/learn.css";
import "./checkout.css";

export const metadata = pageMetadata(s.path, s.title + " | AgentEconomy", s.summary);
const url = SITE_URL + s.path;
const disclosureCounts = [
  { label: "Agent ordering or payment described", total: s.records.filter(row => row.group === "action").length },
  { label: "Completed agent transaction confirmed", total: s.records.filter(row => ["mc", "first"].includes(row.id)).length },
  { label: "Agents’ share of completed orders reported", total: 0 },
];
const src = (id: string) => s.records.find(r => r.id === id)!.url;
const cite = quote + " AgentEconomy, “" + s.title + "” Updated " + stamp(s.revised) + ". " + url;
const sources = [...s.records.map(r => r.url), septemberSource, screening.source,
  researchSurvey.source, researchSurvey.comparison, tasks.source, alexaSource];
const json = {
  "@context": "https://schema.org", "@graph": [
    { "@type": "Article", headline:s.title, description:s.summary, mainEntityOfPage:url,
      datePublished:s.date, dateModified:s.revised, author:compilation("checkout").creator,
      citation:[...sources,comparisonPaper], articleSection:"Agentic commerce", about:{"@id":url+"#data"} },
    { "@type":"Dataset", "@id":url+"#data", name:"AI product research, comparison, conversion and checkout evidence",
      description:"Three US surveys of shopping behavior, assistant engagement, seven classified disclosures and retail calculations from Shopify and Adobe.",
      url, ...compilation("checkout"), dateModified:s.revised, isBasedOn:sources,
      distribution:["evidence","calculations"].map(file=>({
        "@type":"DataDownload", encodingFormat:"text/csv", contentUrl:url+"/"+file+".csv",
      })) },
  ],
};

function ShoppingTasks() {
  const groups = [
    ["Discover products",screening.discovery],
    ["Compare products",screening.comparison],
    ["Compare retailers",screening.retailers],
    ["Buy automatically",screening.automatic],
  ] as const;
  return <figure className="checkout-chart shop-tasks">
    <figcaption>Where shoppers used AI</figcaption>
    <div>U.S. groceries and everyday goods · November 2026</div>
    {groups.map(([label,share])=><div key={label} className="shop-task">
      <div>{label} <b>{share.toFixed(1)}%</b></div>
      <div aria-hidden="true"><i style={{width:100*share/20+"%"}}/></div>
    </div>)}
    <div className="shop-axis" aria-hidden="true"><span>0%</span><span>10%</span><span>20%</span></div>
    <small><a href={screening.source}>Big Chalk ↗</a> · {screening.respondents.toLocaleString("en-US")} U.S. consumers<br/>Share of all respondents. Multiple answers allowed.</small>
  </figure>;
}

function RevenueChart() {
  const measures = [
    ["revenue","Revenue per visit"],["conversion","Conversion rate"],["spend","Revenue per buying visit"],
  ] as const;
  return <figure className="checkout-chart">
    <figcaption>How AI referrals compared with other visits</figcaption>
    <div>U.S. retail · Cyber Monday · Relative advantage</div>
    <div className="shop-key"><span>2025</span><span>2026</span></div>
    {measures.map(([key,label])=><div key={key} className="shop-pair">
      <span>{label}</span>
      {[before,after].map(row=><div key={row.period}>
        <i style={{width:premium(row[key])/1.1+"%"}} aria-hidden="true"/>
        <b><span className="sr-only">{row.period} </span>+{premium(row[key])}%</b>
      </div>)}
    </div>)}
    <small>Source · <a href={src("adobe")}>Adobe Analytics ↗</a><br/>AgentEconomy calculated the last pair.</small>
  </figure>;
}

export default function Article() {
  return <><HeaderSection/><main className="lab lab-story checkout" id="overview">
    <nav className="lab-bread"><a href="/research">← All research</a></nav>
    <header className="lab-intro">
      <div>
        <div className="lab-label">Agentic commerce &nbsp; / &nbsp; Retail</div>
        <h1>{s.headline[0]}{" "}<em>{s.headline[1]}</em></h1>
        <p>In a <a href={researchSurvey.source}>U.S. survey</a>, nearly <strong>{researchSurvey.switched}%</strong> of shoppers who used AI said they had switched brands on its recommendation. A checkout record shows which brand won the sale. It rarely tells you which one AI helped rule out.</p>
        <div className="shop-byline">AgentEconomy · {stamp(s.date)}<br/>Updated <time dateTime={s.revised}>{stamp(s.revised)}</time></div>
      </div>
      <ShoppingTasks/>
    </header>
    <div className="lab-columns">
      <article className="lab-prose">
        <section id="finding">
          <h2>The first decision is what to rule out</h2>
          <p>Imagine asking for a coffee machine under $300 that fits beneath a low cabinet and has a removable water tank. An assistant checks dimensions, compares features and flags a model that needs extra clearance to refill. You visit two stores and pay at one. The third store never sees you.</p>
          <p>That missing visit matters. <strong>AI can change which products a shopper considers before a retailer records a single click.</strong> To measure that influence, we started with what shoppers say they do, then checked what retailers and payment networks can observe.</p>
        </section>

        <section id="shortlist">
          <h2>More shoppers are researching products with AI</h2>
          <p>In <a href={researchSurvey.source}>Envision Horizons’ February 2026 survey</a> of {researchSurvey.respondents.toLocaleString("en-US")} U.S. consumers, {researchSurvey.later}% said they had used AI to research products. The firm <a href={researchSurvey.comparison}>reported {researchSurvey.earlier}% in its 2025 study</a>, a rise of {(researchSurvey.later-researchSurvey.earlier).toFixed(1)} percentage points. The brand-switching figure above applies only to AI shoppers in the 2026 survey.</p>
          <p>What does that research involve? <a href={tasks.source}>CCIA and Morning Consult</a> asked {tasks.respondents.toLocaleString("en-US")} U.S. adults who had used AI when shopping for apparel, accessories or sporting goods. In September 2026, {tasks.price}% reported comparing prices across stores, {tasks.quality}% checking quality or summarizing reviews, {tasks.discovery}% discovering products they hadn’t considered, and {tasks.fit}% checking size, fit or materials.</p>
          <p>Those tasks can change a decision in either direction. A recommendation can introduce a brand. A comparison can eliminate it. The brand-switching result is what shoppers recall, so it cannot tell us how many sales would have gone elsewhere without AI.</p>
          <p>Retailer data also show rising use. In its <a href={alexaSource}>third-quarter 2026 results</a>, Amazon reported a {interactionGrowth}% year-over-year increase in interactions with Alexa for Shopping. That total includes many tasks. It corroborates growth in assistant use without telling us how often a comparison changed someone’s mind.</p>
        </section>

        <section id="comparison">
          <h2>How much comparison happens without automatic buying?</h2>
          <p><a href={screening.source}>Big Chalk’s November survey</a> lets us compare two behaviors in the same group of U.S. consumers. For groceries and everyday goods, {screening.comparison}% used AI to compare products and {screening.automatic}% used it to buy automatically. That makes comparison <strong>{comparisonMultiple.toFixed(1)} times</strong> as common as automatic buying. People could select both.</p>
          <p>Give automatic buying the greatest possible overlap. Even if everyone who reported it also compared products, <strong>at least three in four people who used AI for comparison did not report automatic buying</strong>. The actual share could be higher.</p>
          <p>This gap tells us how people use AI across shopping occasions. It cannot tell us whether any particular comparison led to a purchase. For that, we looked at the visitors who reached a store.</p>
        </section>

        <section id="revenue">
          <h2>AI referrals converted more often than other visits</h2>
          <p>On Cyber Monday 2026, <a href={src("adobe")}>Adobe</a> recorded 91% more visits from AI links to U.S. retail sites than on Cyber Monday 2025. The value of those visits changed too. For every $100 in revenue from a given number of non-AI visits, the same number of AI referrals generated about $135 in 2025 and $203 in 2026. Each year has its own $100 benchmark.</p>
          <RevenueChart/>
          <p>Two things can raise revenue per visit. A larger fraction of visits can end in a purchase, or those buying visits can bring in more money. We separated the two using Adobe’s reported conversion and revenue figures.</p>
          <figure className="shop-split">
            <figcaption>What widened the revenue advantage?</figcaption>
            <div className="shop-stat">+{Math.round(gap)} <span>percentage points</span></div>
            <div className="shop-track" aria-hidden="true"><i style={{width:100*conversionPoints/gap+"%"}}/></div>
            <div className="shop-line">Conversion rate <b>+{conversionPoints.toFixed(1)} pts</b></div>
            <div className="shop-line">Revenue per buying visit <b>+{spendPoints.toFixed(1)} pts</b></div>
            <small>AgentEconomy estimates using rounded Adobe figures. <a href="#method">See the calculation ↓</a></small>
          </figure>
          <p>The relative conversion advantage grew from {premium(before.conversion)}% to {premium(after.conversion)}%. Revenue per visit that ended in a purchase rose much less relative to other channels, from roughly a {premium(before.spend)}% premium to about {premium(after.spend)}%. That explains why nearly all of the widening gap came from conversion.</p>
          <p>There’s a useful check outside the holiday weekend. In <a href={septemberSource}>September 2026</a>, Adobe found a {premium(september.conversion)}% conversion advantage and {premium(september.revenue)}% more revenue per visit. Dividing the two ratios implies about {Math.abs(premium(september.spend))}% <em>less</em> revenue per buying visit. AI referrals still delivered more revenue per visit even when the people who bought spent slightly less per visit.</p>
        </section>

        <section id="orders">
          <h2>Shopify saw orders outpace traffic</h2>
          <p>Across Black Friday through Cyber Monday, <a href={src("shop")}>Shopify</a> reported {shop.traffic}× the prior year’s AI traffic to storefronts and {shop.orders}× the orders from AI channels. If both measures cover the same traffic and attribution rules, that implies roughly <strong>{premium(ordersIndex)}% more orders per unit of AI traffic</strong> than a year earlier ({shop.orders} ÷ {shop.traffic}).</p>
          <p>Shopify also reported nearly twice the rate of new-buyer orders from AI channels compared with other online channels. For a merchant, that raises a practical question. Are assistants introducing first-time customers who will come back on their own? The weekend data can identify an acquisition opportunity. It cannot tell us whether those buyers returned.</p>
          <p>Shopify compares its AI channel with its own past. Adobe compares AI with other traffic on the same day. Both are consistent with shoppers arriving after narrowing their choices. Neither company can see the products those shoppers ruled out before clicking.</p>
        </section>

        <section id="limits">
          <h2>Would the customer have bought anyway?</h2>
          <p>A shopper who has already compared six coffee machines may use an assistant only to find the cheapest seller. That shopper was close to buying before the click. An assistant might shift the sale between retailers without creating any extra demand.</p>
          <p>An earlier <a href={comparisonPaper}><i>Marketing Science</i> study of 973 e-commerce sites</a> offers a useful counterexample. From August 2024 through July 2025, ChatGPT referrals beat paid social on conversion and revenue per session but trailed the other traditional channels studied. That research tracked one main referrer and used last-click attribution. Adobe covers a wider set of AI sources in a later period. A change in the mix of stores or channels alone could change the ranking.</p>
          <p>To test whether AI creates new sales, a merchant could randomly make its shopping assistant available to some eligible visitors, then compare completed orders and returns across <strong>all</strong> visitors assigned to each group. Comparing only people who chose to use it would bring the same selection problem back.</p>
        </section>

        <section id="checkout">
          <h2>Who actually checked out?</h2>
          <p>The clearest consumer example is a ride to Singapore’s Changi Airport. <a href={src("mc")}>Mastercard</a> says the agent booked the ride and the customer confirmed the purchase using a passkey. A person retained authority while software carried out the booking.</p>
          <p><a href={src("first")}>Visa</a> reported hundreds of completed purchases with partners under controlled conditions. Its separate <a href={src("bill")}>BILL and Billtrust announcement</a> describes a live pilot for paying approved business invoices. The release explains what an agent can do, without identifying a completed invoice payment. That difference changes our count.</p>
          <figure className="shop-count" id="disclosures">
            <figcaption>What companies disclosed</figcaption>
            <dl>{disclosureCounts.map(({ label, total }) =>
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <span className="shop-seven" aria-hidden="true">{s.records.map((row, i) =>
                    <i key={row.id} className={i < total ? "filled" : ""} />)}</span>
                  <span className="shop-tally">{total}<span> of {s.records.length}</span></span>
                </dd>
              </div>
            )}</dl>
            <small>Visa and Mastercard reported completed transactions. No announcement gave both agent orders and total orders for the same merchants and period.</small>
          </figure>
          <p>Even the biggest transaction count in the sample doesn’t close that gap. <a href={src("ali")}>Alipay</a> reported over 120 million AI Pay transactions during February 5–11, 2026. That week predates the April announcement of its service for OpenClaw-type agents. The earlier count covers the whole AI Pay product, including voice commands. It cannot tell us how many purchases the new agents made.</p>
          <p>Meanwhile, <a href={src("visa")}>Visa’s 175-plus participating issuers across 45 markets</a> measure how far preparations have spread. Enrollment gives us no count of active issuers processing agent orders. Visa issued three of the seven releases, so even the number of announcements exaggerates the breadth of independent evidence.</p>
        </section>

        <section className="shop-conclusion" id="outlook">
          <h2>What checkout data misses</h2>
          <p><strong>AI’s clearest role in shopping today is helping people decide what deserves consideration.</strong> More consumers report using AI for research. They use it to compare features, check reviews and find alternatives. In everyday goods, comparison was about four times as common as automatic buying.</p>
          <p>This matters even when the shopper makes the final choice and pays in person. The coffee machine that failed the clearance test lost its chance before the shopper visited a store. A retailer counting only AI referrals would miss that decision entirely.</p>
          <p>We would measure two things separately. Ask shoppers which products they were considering before and after using an assistant, including people who bought nothing. Then match those changes, with consent, to orders and record who selected the item, who authorized payment and who submitted it.</p>
          <p>A confirmed booking shows that an agent can carry out an instruction. None of the seven announcements tells us how often shoppers delegate the final choice or payment. <strong>For a brand, the first measurable question is how often AI puts its product on a shopper’s list, or takes it off.</strong></p>
        </section>
      </article>
      <aside className="lab-metric">
        <div className="lab-label">In this study</div>
        <a href="#shortlist">Product research</a>
        <a href="#comparison">Comparison vs. buying</a>
        <a href="#revenue">Revenue per visit</a>
        <a href="#orders">Shopify orders</a>
        <a href="#limits">The selection problem</a>
        <a href="#checkout">The checkout test</a>
        <a href="#outlook">What checkout misses</a>
        <a href="#evidence">Seven disclosures ↓</a>
        <a href={s.path+"/calculations.csv"} download>Calculations CSV ↓</a>
      </aside>
    </div>

    <Study/>
    <div className="lab-columns">
      <div className="lab-prose">
        <section id="method">
          <h2>How to reproduce the analysis</h2>
          <p>The surveys cover different populations, categories and recall periods. They include AI assistants that answer questions as well as agents that can take action. We count assistance with a choice separately from authority to place an order. We use Envision Horizons’ own year-over-year comparison as a directional indicator. Its public summary does not establish identical question wording or sampling across years. CCIA’s Figure 40 covers AI users in the specified categories. Big Chalk covers all respondents, including nonusers. We never pool the surveys.</p>
          <p>For Big Chalk, {screening.comparison} ÷ {screening.automatic} gives {comparisonMultiple.toFixed(1)}. With maximum overlap, at least ({screening.comparison} − {screening.automatic}) ÷ {screening.comparison}, or about {minimumComparisonOnly.toFixed(1)}% of those comparing, did not report automatic buying. This bound uses rounded sample percentages and makes no claim about the order of events or the broader population.</p>
          <p>We froze the <a href="/agentic-commerce#reports">seven company disclosures</a> on December 14, 2026. We counted each announcement once and kept the original groups. For completion we required explicit reporting that an agent carried out a purchase or payment. The three surveys, Amazon results, September Adobe comparison and academic paper sit outside that count. We did not audit individual purchases.</p>
          <p>Missing records matter for future checkout estimates. Suppose a store filled 1,000 orders. An agent submitted 30, a person submitted 920, and 50 were unclassified. The agent share lies between <strong>3% and 8%</strong>. That illustrative range measures who submitted the order. The shopper could still have chosen the product and approved payment.</p>
          <p>For Adobe, divide the AI figure by the non-AI figure in each period. Let C be relative conversion and R relative revenue per visit. Implied relative revenue per buying visit S equals R ÷ C. For 2026, 2.03 ÷ 1.72 gives 1.18. One visit could contain multiple orders. This calculation assumes both reported ratios cover the same visits, with consistent weighting.</p>
          <p>We split the change in R by changing C first, then S, and repeating in reverse. Conversion accounts for 63.5 or 64.9 points depending on the order. The chart averages the two to share the interaction equally. This is an accounting breakdown. Neither channel’s absolute conversion rate nor the causal effect of AI can be recovered from these ratios.</p>
          <p>For Shopify we read the reported multiples as levels relative to 2025. We have no matched session logs. Orders may come through channels without a storefront visit, so we use the ratio only to compare growth.</p>
        </section>
        <div className="lab-sources"><h2>Cite this research</h2><blockquote>{cite}</blockquote><CitationButton text={cite}/></div>
      </div>
      <aside className="lab-metric" id="data"><div className="lab-label">Study files</div>
        <a href={s.path+"/evidence.csv"} download>Seven disclosures ↓</a>
        <a href={s.path+"/calculations.csv"} download>Survey &amp; retail calculations ↓</a>
        <a href={usage+"#checkout"}>Reuse terms →</a>
      </aside>
    </div>
    <div className="lab-trail"><a href="/research">← All research</a><a href="/learn/agentic-commerce">What is agentic commerce? →</a></div>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(json)}}/>
  </main><FooterSection/></>;
}
