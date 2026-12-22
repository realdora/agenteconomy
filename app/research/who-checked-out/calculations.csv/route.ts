import { research } from "@/lib/learn";
import { compilation } from "@/lib/dataset-rights";
import { before, after, september, septemberSource, shop, ordersIndex, gap, conversionPoints, spendPoints,
  comparisonMultiple, minimumComparisonOnly, researchSurvey, tasks, screening, alexaSource, interactionGrowth } from "@/lib/checkout-analysis";

export const dynamic = "force-static";
export function GET() {
  const src = (id: string) => research.records.find(r => r.id === id)!.url;
  const rows = [
    ["period","metric","value","unit","calculation","source"],
    ...[
      ["Discover products",screening.discovery],["Compare products",screening.comparison],
      ["Compare retailers",screening.retailers],["Automatic purchase",screening.automatic],
    ].map(([metric,value]) => ["November 2026",metric,value,"% of all respondents",
      "Big Chalk US everyday goods n=" + screening.respondents + " multiple selections",screening.source]),
    ["November 2026","Comparison relative to automatic purchase",comparisonMultiple,"multiple","Comparison share / automatic share",screening.source],
    ["November 2026","Minimum share of comparers not reporting automatic purchase",minimumComparisonOnly,"% of comparers","100 * (1 - automatic share / comparison share)",screening.source],
    ["2025","Used AI for product research",researchSurvey.earlier,"% of respondents","Envision Horizons prior survey per publisher",researchSurvey.comparison],
    ["February 2026","Used AI for product research",researchSurvey.later,"% of respondents","Envision Horizons US n=" + researchSurvey.respondents,researchSurvey.source],
    ["February 2026 vs 2025","Change in product research use",(researchSurvey.later-researchSurvey.earlier).toFixed(1),"percentage points","2026 share minus 2025 share",researchSurvey.comparison],
    ["February 2026","Reported brand switch",researchSurvey.switched,"% of AI shoppers","Envision Horizons approximate rounded share",researchSurvey.source],
    ...[
      ["Compare prices",tasks.price],["Reviews or quality",tasks.quality],
      ["New products considered",tasks.discovery],["Size fit or materials",tasks.fit],
    ].map(([metric,value]) => ["September 2026",metric,value,"% of AI shoppers in selected categories",
      "CCIA and Morning Consult Fig. 40 US n=" + tasks.respondents + " multiple selections",tasks.source]),
    ["Q3 2026 release","Alexa for Shopping interactions",interactionGrowth,"% growth year over year","Amazon all assistant tasks",alexaSource],
    ...[before, after, september].flatMap(d => {
      const source = d === september ? septemberSource : src("adobe");
      const unit = "AI / non-AI in same period";
      return [
        [d.period,"C conversion",d.conversion,unit,"1 + reported relative lift",source],
        [d.period,"R revenue per visit",d.revenue,unit,"1 + reported relative lift",source],
        [d.period,"S revenue per converting visit",d.spend,unit,"R / C",source],
      ];
    }),
    ...[
      ["Change in relative revenue per visit",gap,"100 * (R26 - R25)"],
      ["Conversion contribution",conversionPoints,"50 * (C26 - C25) * (S26 + S25)"],
      ["Spend contribution",spendPoints,"50 * (S26 - S25) * (C26 + C25)"],
    ].map(row => ["Cyber Monday 2026 vs 2025",row[0],row[1],"percentage points",row[2],src("adobe")]),
    ...[
      ["T storefront traffic",shop.traffic,"Reported multiple"],
      ["O AI channel orders",shop.orders,"Reported multiple"],
      ["Relative orders per unit of traffic",ordersIndex,"O / T assuming matched attribution"],
    ].map(row => ["Black Friday through Cyber Monday 2026 vs 2025",row[0],row[1],"Multiple of prior year",row[2],src("shop")]),
  ];
  return new Response(rows.map(r => r.join(",")).join("\r\n") + "\r\n", { headers: {
    "Content-Type":"text/csv; charset=utf-8",
    "Content-Disposition":'attachment; filename="agenteconomy-shopping-calculations-2026-12.csv"',
    Link: `<${compilation("checkout").license}>; rel="license"`,
  } });
}
