import type { Metadata } from "next";

// Shared SEO helpers.

// Serialize a JSON-LD object for injection into a <script type="application/ld+json">
// via dangerouslySetInnerHTML. Escaping "<" as its JSON unicode escape ("<")
// prevents any string value (feed-sourced or otherwise) from closing the <script>
// tag early (e.g. "</script>") — the XSS vector for inline JSON-LD. Route EVERY
// ld+json serialization through this so all current and future pages are immune.
export const safeJsonLd = (o: unknown): string => JSON.stringify(o).replace(/</g, "\\u003c");

export const SITE_NAME = "AgentEconomy";
export const SITE_TITLE = "Agent Economy Data & Research | AgentEconomy";
export const SITE_DESCRIPTION = "Explore AI agent payments, commerce, jobs and adoption. Compare company reports, web scans and blockchain activity with dates, sources and open data.";
export const GUIDE_PATH = "/stats/what-is-the-agent-economy";
export const SITE_URL = "https://agenteconomy.to";
export const OG_IMAGE = "/og.png?v=research1";

export function pageMetadata(path: string, title: string, description: string): Metadata {
  const url = new URL(path, SITE_URL).href;
  return {
    title, description, alternates: { canonical: url },
    openGraph: {
      type: "website", url, siteName: SITE_NAME, title, description,
      images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: SITE_TITLE }],
    },
    twitter: {
      card: "summary_large_image", site: "@realdora_eth", creator: "@realdora_eth",
      title, description, images: [OG_IMAGE],
    },
  };
}

// Page-level structured data for the reference pages (about, methodology, reports).
export function pageJsonLd(type: string, path: string, metadata: Metadata, extra: object = {}, more: object[] = []) {
  const url = SITE_URL + path;
  return safeJsonLd({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": type, "@id": url + "#page", url,
        name: metadata.title, description: metadata.description, inLanguage: "en",
        isPartOf: { "@id": SITE_URL + "/#website" }, publisher: { "@id": SITE_URL + "/#organization" },
        ...extra,
      },
      ...more,
    ],
  });
}
