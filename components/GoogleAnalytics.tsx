"use client";

import Script from "next/script";
import { trackUsage } from "@/lib/analytics-events";
import { reportAttribution } from "@/lib/distribution.mjs";

let measured = false;
function recordArrival() {
  if (measured) return;
  measured = true;
  const tag = reportAttribution(window.location.href);
  if (tag) trackUsage("share_landing", { ...tag, action: "report" });
}

const gaId = process.env.NEXT_PUBLIC_GA_ID;
const cookieDomain = ".agenteconomy.to";

export function GoogleAnalytics() {
  if (!gaId) {
    return null;
  }

  const encodedGaId = encodeURIComponent(gaId);

  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodedGaId}`} strategy="afterInteractive" />
      <Script
        id="ga4-init"
        // Next calls onReady before appending inline scripts. Wait for the gtag queue.
        onReady={() => queueMicrotask(recordArrival)}
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', ${JSON.stringify(gaId)}, { cookie_domain: ${JSON.stringify(cookieDomain)} });
`,
        }}
      />
    </>
  );
}
