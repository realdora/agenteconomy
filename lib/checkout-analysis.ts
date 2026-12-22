// Fixed inputs for the Dec 21 edition. All Adobe comparisons use non-AI
// visits in the SAME period as the denominator. Round only for display.
export const septemberSource = "https://business.adobe.com/blog/ai-traffic-higher-revenue-per-visit-retail-holiday";
export const comparisonPaper = "https://pubsonline.informs.org/doi/10.1287/mksc.2025.0489";
function observation(period: string, conversion: number, revenue: number) {
  return { period, conversion, revenue, spend: revenue / conversion };
}
export const before = observation("Cyber Monday 2025", 1.17, 1.35);
export const after = observation("Cyber Monday 2026", 1.72, 2.03);
export const september = observation("September 2026", 1.90, 1.83);
export const shop = { traffic: 5.8, orders: 6.6 };
export const ordersIndex = shop.orders / shop.traffic;

// Split the change in C × S between the two factors by averaging both
// substitution orders. The two components sum to the change in R.
export const gap = (after.revenue - before.revenue) * 100;
export const conversionPoints = (after.conversion - before.conversion) *
  (before.spend + after.spend) / 2 * 100;
export const spendPoints = gap - conversionPoints;
export const premium = (ratio: number) => Math.round((ratio - 1) * 100);

// The tasks below come from separate surveys. Each rate uses the full
// sample stated for its question. Within-survey responses may overlap.
export const screening = {
  source: "https://bigchalkanalytics.com/ai-and-us-cpg-shoppers-fall-2026/",
  respondents: 6774,
  discovery: 15.6, comparison: 15.3, retailers: 10.0, automatic: 3.7,
};
export const comparisonMultiple = screening.comparison / screening.automatic;
// If every automatic buyer also compared, this many comparers still
// did not report automatic buying. No respondent-level data are assumed.
export const minimumComparisonOnly = 100 * (1 - screening.automatic / screening.comparison);
export const researchSurvey = {
  source: "https://www.envisionhorizons.com/2026-ai-shopping-report/",
  comparison: "https://www.einpresswire.com/article/944004227/envision-horizons-laura-meyer-named-finalist-for-stevie-award-in-2026-stevie-awards-for-women-in-business",
  respondents: 1035, earlier: 49, later: 63.1, switched: 79,
};
export const tasks = {
  source: "https://ccianet.org/wp-content/uploads/securepdfs/2026/11/2026-SPICE-Report_Final.pdf#page=51",
  respondents: 1323, price: 32, quality: 28, discovery: 27, fit: 21,
};
export const alexaSource = "https://ir.aboutamazon.com/news-release/news-release-details/2026/Amazon-com-Announces-Third-Quarter-Results/";
export const interactionGrowth = 570;

// A stricter reading of the three workflow examples. Retain the seven
// original classifications and their review date for reproducibility.
export const execution = {
  first: "Controlled completions",
  mc: "Live booking completed",
  bill: "Pilot announced, no completion count",
};
export function executionNote(id: string) {
  return Object.hasOwn(execution, id) ? execution[id as keyof typeof execution] : "No identified agent checkout in the metric";
}
