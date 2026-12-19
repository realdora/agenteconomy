// Fixed set of Dashboard snapshots also served at the root of the website.
// Match the dashboard's CORS policy. Reject unrelated JSON (e.g. error pages).
export const feeds = new Map([
  ["data.json", { cors: true, field: "x402" }],
  ["web-sources.json", { cors: true, field: "schema" }],
  ["commerce-disclosures.json", { cors: true, field: null }],
  ["monthly-reports.json", { cors: false, field: "reports" }],
  ["tempo-data.json", { cors: false, field: "daily" }],
  ["coverage-extensions.json", { cors: false, field: "runs" }],
]);
