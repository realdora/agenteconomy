import { existsSync } from "node:fs";

// A paired Preview stages the six public JSON files from the exact dashboard
// build under public/. Keep those build artifacts out of both production and Git.
const paired = process.env.VERCEL_ENV === "preview" && process.env.AE_PREVIEW_FEEDS === "1";
const snapshots = ["data", "coverage-extensions", "monthly-reports", "tempo-data", "web-sources", "commerce-disclosures"]
  .map(name => "public/" + name + ".json");
if (paired && snapshots.some(file => !existsSync(file))) {
  throw new Error("Missing dashboard snapshot for paired Preview");
}
if (!paired && snapshots.some(file => existsSync(file))) {
  throw new Error("Do not shadow the live feeds with Preview snapshots");
}
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  {
    // Enforced, not report-only. The report-only run flagged exactly one real
    // violation before this switch — GA4 loads a tracking pixel from
    // googletagmanager.com, which the old img-src did not list — so that origin
    // is added below. (The other report-only entry was the console notice that
    // 'upgrade-insecure-requests' is inert in report-only mode; enforcing is
    // what makes it take effect.)
    //
    // 'unsafe-inline' has to stay for now: the app ships ~30 inline scripts per
    // page (Next's hydration payload plus the JSON-LD blocks) and ~180 inline
    // style attributes, and nothing is nonce-tagged. Feed-derived strings that
    // reach a <script> go through safeJsonLd, so the inline surface is not
    // attacker-writable today; dropping 'unsafe-inline' needs nonce plumbing
    // through the layout and is a separate change.
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'self'",
      "form-action 'self'",
      "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com",
      "font-src 'self'",
      // vercel-insights.com is for Vercel Speed Insights: its script beacons to
      // /_vercel/speed-insights/vitals (same-origin) but falls back to
      // https://vitals.vercel-insights.com/v2/vitals, which 'self' would block.
      // Vercel Web Analytics needs nothing extra — its script and beacon are
      // both same-origin under /_vercel/insights.
      "connect-src 'self' https://dashboard.agenteconomy.to https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://*.vercel-insights.com",
      "upgrade-insecure-requests",
    ].join("; "),
  },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { AE_USE_STAGED_FEEDS: paired ? "1" : "0" },
  ...(paired ? { outputFileTracingIncludes: { "/*": snapshots } } : {}),
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: "/(.*)",
        // Preview aliases need the same indexing policy as the generated deployment URL.
        headers: process.env.VERCEL_ENV === "preview"
          ? [...securityHeaders, { key: "X-Robots-Tag", value: "noindex, nofollow" }]
          : securityHeaders,
      },
    ];
  },
  // After the apex cutover (v4 becomes agenteconomy.to), keep the public data API
  // at apex (decision A) by proxying to the dashboard project, where the pipeline
  // keeps these files fresh. The advertised agenteconomy.to/data.json URL is
  // preserved and v4's own DATA_URL fetches keep resolving — no DATA_URL change.
  async rewrites() {
    if (paired) return [];
    return [
      { source: "/monthly-reports.json", destination: "https://dashboard.agenteconomy.to/monthly-reports.json" },
      { source: "/data.json", destination: "https://dashboard.agenteconomy.to/data.json" },
      { source: "/commerce-disclosures.json", destination: "https://dashboard.agenteconomy.to/commerce-disclosures.json" },
      { source: "/web-sources.json", destination: "https://dashboard.agenteconomy.to/web-sources.json" },
      { source: "/coverage-extensions.json", destination: "https://dashboard.agenteconomy.to/coverage-extensions.json" },
    ];
  },
};

export default nextConfig;
