import type { feeds } from "./feed-catalog";
import { SITE_URL } from "./seo";

// Each version describes the compilation and preserves separate upstream rights.
// Keep old URLs stable when updating the notice.
export const usage = "/data/usage-v1";
export const radarLicense = "https://creativecommons.org/licenses/by-nc/4.0/";
export const radarSource = "https://developers.cloudflare.com/api/radar/agent-readiness/methods/summary/";
export const feedRights = {
  "commerce-disclosures.json": "disclosures",
  "web-sources.json": "web",
  "data.json": "activity",
  "coverage-extensions.json": "coverage",
  "tempo-data.json": "tempo",
  "monthly-reports.json": "monthly",
} as const satisfies Record<typeof feeds[number][0], string>;

type Scope = typeof feedRights[keyof typeof feedRights] | "ucp" | "checkout";
export function compilation(scope: Scope) {
  return {
    creator: { "@type": "Organization", "@id": SITE_URL + "/#organization", name: "AgentEconomy", url: SITE_URL },
    license: SITE_URL + usage + "#" + scope,
    isAccessibleForFree: true,
  };
}

export const radarInput = {
  "@type": "CreativeWork",
  name: "Cloudflare Radar Agent Readiness weekly counts",
  url: radarSource,
  creator: { "@type": "Organization", name: "Cloudflare", url: "https://www.cloudflare.com/" },
  license: radarLicense,
};
