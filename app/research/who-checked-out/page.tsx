import { HeaderSection } from "@/components/landing/HeaderSection";
import { FooterSection } from "@/components/landing/FooterSection";
import { CitationButton } from "@/components/CitationButton";
import { ReportNotify } from "@/components/ReportNotify";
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
    <figcaption>What shoppers let AI do</figcaption>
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
        <p>A receipt tells a store which coffee machine you chose. It can’t tell a rival brand that it lost the sale when an AI assistant pointed out that the lid wouldn’t open under your cabinet.</p>
        <div className="shop-byline">AgentEconomy · {stamp(s.date)}<br/>Updated <time dateTime={s.revised}>{stamp(s.revised)}</time></div>
      </div>
      <figure className="checkout-chart shop-switch">
        <figcaption>Nearly <b>{researchSurvey.switched}%</b></figcaption>
        <div>of AI shoppers in a U.S. survey said they had switched brands on an AI recommendation.</div>
        <small><a href={researchSurvey.source}>Envision Horizons ↗</a> · February 2026<br/>The full survey included {researchSurvey.respondents.toLocaleString("en-US")} consumers. The public summary does not give the number who answered the brand question.</small>
      </figure>
    </header>
    <div className="lab-columns">
      <article className="lab-prose">
        <section id="finding">
          <h2>Which brand did the shopper rule out?</h2>
          <p>Imagine you’ve always bought the same brand of coffee machine. Your usual brand has just one model under your $300 limit. You tell an assistant how much space you have under the kitchen cabinet and ask it to compare that machine with two competing models. All three fit beneath the cabinet. Then the assistant points out that the lid on your usual brand won’t open all the way. You check the open-lid height in the manual, then switch to another brand with a water tank that slides out at the front.</p>
          <p>You changed your mind before you visited a store. <strong>By the time a retailer can count a click, a competing brand may already have lost the sale.</strong></p>
          <p>Envision Horizons asked shoppers about that kind of change. Nearly {researchSurvey.switched}% refers to the people who shopped with AI in its survey. It doesn’t mean that {researchSurvey.switched}% of purchases went to a new brand. One person who switched once in a year of shopping could answer yes.</p>
        </section>

        <section id="measure">
          <h2>How would we measure a change of mind?</h2>
          <p>Start before the shopper opens the chat. Ask which brands they would consider, which one they prefer and why. Ask the same questions after the chat. With their permission, compare both answers with what they eventually bought. Include people who bought nothing.</p>
          <p>Now imagine a second shopper who wanted the model with the slide-out tank all along. She asks AI to find the lowest price and ends up buying the same machine at the same store as you. Your receipts show the same product at the same price. Only one of you changed brands.</p>
          <p>To estimate how much of that change AI caused, we’d also need a comparable group shopping without the assistant. The published survey captures what people remember. It can’t show what they would have bought on their own.</p>
        </section>

        <section id="shortlist">
          <h2>What do shoppers ask AI to compare?</h2>
          <p>In the same <a href={researchSurvey.source}>Envision Horizons survey</a>, {researchSurvey.later}% of <strong>all respondents</strong> said they had used AI to research products. The firm <a href={researchSurvey.comparison}>reported {researchSurvey.earlier}% in 2025</a>. The two reports suggest an increase. We can’t confirm the researchers asked exactly the same question or recruited shoppers the same way both years.</p>
          <p>A separate <a href={tasks.source}>CCIA and Morning Consult survey</a> asked {tasks.respondents.toLocaleString("en-US")} U.S. adults who had used AI when shopping for apparel, accessories or sporting goods. In September 2026, {tasks.price}% reported comparing prices, {tasks.quality}% checking quality or summarizing reviews, {tasks.discovery}% discovering products they hadn’t considered and {tasks.fit}% checking size, fit or materials.</p>
          <p>Price comparisons can shift an order between sellers of the same model. Finding out that a jacket won’t fit can rule out a model. The shopper might still choose another jacket from the same brand.</p>
        </section>

        <section id="comparison">
          <h2>Comparing products is more common than letting AI buy</h2>
          <p><a href={screening.source}>Big Chalk</a> asked a different group of {screening.respondents.toLocaleString("en-US")} U.S. consumers about groceries and everyday goods in November 2026. Comparing products with AI was <strong>{comparisonMultiple.toFixed(1)} times as common</strong> as letting AI complete a purchase automatically.</p>
          <ShoppingTasks/>
          <p>The same person could choose both answers. Suppose every automatic buyer also used AI to compare products. Even then, <strong>at least three in four people who used AI for comparison did not report automatic buying</strong>. The <a href="#survey-math">calculation</a> uses only the Big Chalk survey.</p>
          <p>We can’t match these people to the shoppers who reported switching brands in the Envision Horizons survey. We don’t know how many of those shoppers placed their own orders.</p>
        </section>

        <section id="limits">
          <h2>What can stores and payment companies see?</h2>
          <p>Imagine you ask an assistant to compare coffee machines, then click an ad to buy one. A store that credits the last click assigns that sale to the ad. Your conversation goes unrecorded in that report.</p>
          <p>When shoppers do click through from an AI service, <a href="#revenue">Adobe</a> can compare purchases on those visits with purchases on other visits. <a href="#orders">Shopify</a> can track how quickly orders from AI channels are growing. Neither comparison reveals the brand a shopper had in mind before opening the chat.</p>
          <p>An agent can place an order that a person approves. <a href={src("mc")}>Mastercard</a> described a ride to Singapore’s Changi Airport. The agent made the booking and the customer confirmed the purchase. We know who submitted the order. We don’t know who chose the car company or whether the customer would call this an automatic purchase.</p>
        </section>

        <section className="shop-conclusion" id="outlook">
          <h2>The sale a brand never sees</h2>
          <p><strong>Of the shoppers who preferred our brand before asking AI, how many ended up buying another one?</strong> A brand can answer that question by matching shoppers’ starting preferences to their purchases. Give everyone the same time to decide, then record who bought the original brand, who bought a different one and who bought nothing. If a shopper doesn’t respond, mark the outcome as unknown.</p>
          <p>Consider two shoppers who both start out preferring the same brand. One keeps it on the list but buys a rival’s machine. The other rules it out and goes home empty-handed. Only the first shopper bought a different brand. To find out whether the brand lost a returning customer, ask which brand the shopper bought last time, too.</p>
          <p>For the coffee machine maker, that means checking whether the assistant knows how much space the lid needs. If it gets that detail wrong, fixing a product description could matter more than making checkout faster. The shopper may never reach checkout at all.</p>
        </section>
      </article>
      <aside className="lab-metric">
        <div className="lab-label">In this study</div>
        <a href="#measure">Measuring a switch</a>
        <a href="#shortlist">What shoppers compare</a>
        <a href="#comparison">Comparing and buying</a>
        <a href="#limits">What stores can see</a>
        <a href="#outlook">What brands can do</a>
        <a href="#evidence">Seven disclosures</a>
        <a href="#method">Data and calculations</a>
      </aside>
    </div>

    <Study/>
    <div className="lab-columns">
      <div className="lab-prose">
        <section id="method">
          <h2>How we checked the numbers</h2>
          <h3 id="survey-math">How much comparison happens without automatic buying?</h3>
          <p>The surveys cover different populations, categories and recall periods. They include AI assistants that answer questions as well as agents that can take action. We count assistance with a choice separately from authority to place an order. We use Envision Horizons’ own year-over-year comparison as a directional indicator. Its public summary does not establish identical question wording or sampling across years. CCIA’s Figure 40 covers AI users in the specified categories. Big Chalk covers all respondents, including nonusers. We never pool the surveys.</p>
          <p>For Big Chalk, {screening.comparison} ÷ {screening.automatic} gives {comparisonMultiple.toFixed(1)}. With maximum overlap, at least ({screening.comparison} − {screening.automatic}) ÷ {screening.comparison}, or about {minimumComparisonOnly.toFixed(1)}% of those comparing, did not report automatic buying. This bound uses rounded sample percentages and makes no claim about the order of events or the broader population.</p>
          <h3 id="checkout">What counts as a completed agent purchase?</h3>
          <p>Big Chalk asked shoppers whether they let AI buy automatically. Our test of company announcements is different. We look for who sent the order or started the payment. A customer can still approve the purchase and leave the booking to the agent.</p>
          <p>We compared seven announcements from five companies. Three describe an agent submitting an order or starting a payment. Only two explicitly report a completed agent transaction. None gives us the share of orders placed by agents for a defined group of stores over a common period.</p>
          <p>The clearest consumer example is a ride to Singapore’s Changi Airport. <a href={src("mc")}>Mastercard</a> says the agent booked the ride and the customer confirmed the purchase using a passkey. A person retained authority while software carried out the booking.</p>
          <p><a href={src("first")}>Visa</a> reported hundreds of completed purchases with partners under controlled conditions. Its separate <a href={src("bill")}>BILL and Billtrust announcement</a> describes a live pilot for paying approved business invoices. The release explains what an agent can do, without identifying a completed invoice payment. That difference changes our count.</p>
          <figure className="shop-count" id="disclosures">
            <figcaption>What the seven announcements disclosed</figcaption>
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
          <h3>Why seven announcements?</h3>
          <p>We used all seven entries in the <a href="/agentic-commerce#reports">company disclosure list</a> we saved on December 14, 2026. Some counted traffic or orders. Others counted uses of a payment product, participation in a program or actions taken by an agent. The list is selective. For example, Mastercard’s <a href="/learn/agent-transactions">November coffee purchase</a> was already public but was not in that snapshot. We kept the set fixed so readers can reproduce the count from the CSV.</p>
          <p>We counted each announcement once. A completed purchase requires an explicit statement that an agent carried out the transaction. We relied on the publishers’ accounts and did not audit individual purchases. The surveys, Amazon results, September Adobe comparison and academic paper sit outside the seven.</p>
          <p>Missing records matter for future checkout estimates. Suppose a store filled 1,000 orders. An agent submitted 30, a person submitted 920, and 50 were unclassified. The agent share lies between <strong>3% and 8%</strong>. That illustrative range measures who submitted the order. The shopper could still have chosen the product and approved payment.</p>
          <h3>Can more use of an assistant tell us who changed brands?</h3>
          <p>Retailer data also show rising use. In its <a href={alexaSource}>third-quarter 2026 results</a>, Amazon reported a {interactionGrowth}% year-over-year increase in interactions with Alexa for Shopping. That total includes many tasks. It corroborates growth in assistant use without telling us how often a comparison changed someone’s mind.</p>
          <h3 id="revenue">Adobe · How much revenue followed an AI link?</h3>
          <p>This comparison starts when someone arrives at a store. It covers visits to U.S. retail sites. We cannot connect these visits to any of the survey respondents above.</p>
          <p>On Cyber Monday 2026, <a href={src("adobe")}>Adobe</a> recorded 91% more visits from AI links to U.S. retail sites than on Cyber Monday 2025. The value of those visits changed too. For every $100 in revenue from a given number of non-AI visits, the same number of AI referrals generated about $135 in 2025 and $203 in 2026. Each year has its own $100 benchmark.</p>
          <p>Why did that gap widen? <strong>People who arrived from AI links were more likely to place an order.</strong> That difference grew between the two holidays. How much they spent on visits that ended in a purchase mattered far less.</p>
          <RevenueChart/>
          <p>On Cyber Monday 2026, an AI referral was {premium(after.conversion)}% more likely to end in a sale than another visit that day. That’s a relative difference. If 10 in 100 other visits led to an order, we’d expect about 17 in 100 AI visits at that ratio. Adobe did not publish these example rates. <a href="#adobe-calculation">See the calculation</a>.</p>
          <p>The same distinction matters outside the holidays. In <a href={septemberSource}>September 2026</a>, revenue per visit from AI was {premium(september.revenue)}% higher than for other visits. Yet among visits that ended in a purchase, revenue was about {Math.abs(premium(september.spend))}% lower. Enough visitors placed orders to more than make up the difference.</p>
          <h3 id="adobe-calculation">How much of the gap came from more visits ending in a sale?</h3>
          <p>Imagine 100 store visits. Ten end in a sale, each bringing in $20. The store earns $200. Now 12 visits end in a sale and each brings in $22. Revenue reaches $264. How much of the extra $64 came from the two additional sales?</p>
          <p>At the old $20 average, two more sales add $40. At the new $22 average, they add $44. Giving the two estimates equal weight assigns $42 to the extra sales and the remaining $22 to higher spending. We applied the same reasoning to Adobe’s comparisons.</p>
          <p>Adobe’s <a href={src("adobe")}>holiday report</a> describes conversion as the share of visits ending in a purchase. We compare AI visits with other visits on the same day. In 2025, the conversion ratio was 1.17 and the revenue per visit ratio was 1.35. In 2026 they were 1.72 and 2.03. The revenue advantage grew from 35% to 103%, a difference of 68 percentage points.</p>
          <ol className="shop-math">
            <li><b>Find the spending ratios.</b> Divide relative revenue per visit by relative conversion. For 2025, 1.35 ÷ 1.17 gives about 1.15. For 2026, 2.03 ÷ 1.72 gives about 1.18. We use the full fractions below. One buying visit can contain several orders.</li>
            <li><b>Change conversion only.</b> The conversion ratio rose by 1.72 − 1.17 = 0.55. Using the earlier spending ratio gives 0.55 × (1.35 ÷ 1.17) × 100 ≈ 63.5 percentage points. Using the later one gives 0.55 × (2.03 ÷ 1.72) × 100 ≈ 64.9 points. Multiplying by 100 puts both answers in percentage points.</li>
            <li><b>Average the two estimates.</b> (63.5 + 64.9) ÷ 2 gives about 64.2 points. That leaves 68 − 64.2 = 3.8 points for the change in spending per buying visit.</li>
          </ol>
          <p>The split assumes both ratios cover the same visits with consistent weighting. It explains how the numbers fit together. Adobe’s published ratios alone cannot tell us whether AI caused anyone to make an extra purchase.</p>
          <figure className="shop-split">
            <figcaption>What widened the revenue advantage?</figcaption>
            <div className="shop-stat">+{Math.round(gap)} <span>percentage points</span></div>
            <div className="shop-track" aria-hidden="true"><i style={{width:100*conversionPoints/gap+"%"}}/></div>
            <div className="shop-line">Conversion rate <b>+{conversionPoints.toFixed(1)} pts</b></div>
            <div className="shop-line">Revenue per buying visit <b>+{spendPoints.toFixed(1)} pts</b></div>
            <small>AgentEconomy estimates using rounded Adobe figures.</small>
          </figure>
          <h3 id="orders">Shopify · How did growth in orders compare with visits?</h3>
          <p>Across Black Friday through Cyber Monday, <a href={src("shop")}>Shopify</a> reported {shop.traffic}× the prior year’s AI traffic to storefronts and {shop.orders}× the orders from AI channels. If both measures cover the same traffic and attribution rules, that implies roughly <strong>{premium(ordersIndex)}% more orders per unit of AI traffic</strong> than a year earlier ({shop.orders} ÷ {shop.traffic}).</p>
          <p>Shopify also reported nearly twice the rate of new-buyer orders from AI channels compared with other online channels. For a merchant, that raises a practical question. Are assistants introducing first-time customers who will come back on their own? To find out, the merchant would have to follow those customers beyond that weekend.</p>
          <p>Shopify compares its AI channel with its own past. Adobe compares AI with other traffic on the same day. Both are consistent with shoppers arriving after narrowing their choices. These figures don’t reveal which products shoppers ruled out before clicking.</p>
          <p>For Shopify we read the reported multiples as levels relative to 2025. We have no matched session logs. Orders may come through channels without a storefront visit, so we use the ratio only to compare growth.</p>
          <h3>Would the customer have bought anyway?</h3>
          <p>A shopper who has already compared six coffee machines may use an assistant only to find the cheapest seller. That shopper was close to buying before the click. An assistant might shift the sale between retailers without creating any extra demand.</p>
          <p>An earlier <a href={comparisonPaper}><i>Marketing Science</i> study of 973 online stores</a> found a different pattern. Between August 2024 and July 2025, visits from ChatGPT did better than visits from paid social media ads on both the chance of a sale and revenue per visit. Other traditional channels in the study did better still.</p>
          <p>The study credited the last click, as in the coffee machine example. Adobe looked at a wider set of AI services at a later date. A change in the mix of stores or channels alone could change the ranking.</p>
          <p>A store can test its own shopping assistant. Randomly offer it to half of eligible visitors and compare orders and returns across <strong>everyone</strong> in the two groups, including those who ignored the offer. That tests the value of offering help on the store’s site. It cannot tell us what happened in a separate chat before anyone arrived.</p>
        </section>
        <div className="lab-sources"><h2>Cite this research</h2><blockquote>{cite}</blockquote><CitationButton text={cite}/></div>
      </div>
      <aside className="lab-metric" id="data"><div className="lab-label">Study files</div>
        <a href={s.path+"/evidence.csv"} download>Seven disclosures ↓</a>
        <a href={s.path+"/calculations.csv"} download>Survey &amp; retail calculations ↓</a>
        <a href={usage+"#checkout"}>Reuse terms →</a>
      </aside>
    </div>
    <ReportNotify kind="research" />
    <div className="lab-trail"><a href="/research">← All research</a><a href="/learn/agentic-commerce">What is agentic commerce? →</a></div>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(json)}}/>
  </main><FooterSection/></>;
}
