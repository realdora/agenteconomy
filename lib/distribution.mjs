// Fixed campaign keys only. Never copy a reader's query string or a visitor ID.
const sources = {
  copy_link: "copy", copy_post: "post", native: "native",
  x_intent: "x", linkedin_intent: "linkedin",
};

export function reportURL(canonical, month, action) {
  const url = new URL(canonical);
  if (!Object.hasOwn(sources, action) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
      url.origin !== "https://agenteconomy.to" || url.pathname !== "/reports/" + month) {
    throw new Error("Unrecognized report link");
  }
  url.search = new URLSearchParams({
    utm_source: sources[action], utm_medium: "share",
    utm_campaign: "ae_report", utm_content: month,
  }).toString();
  return url.href;
}

export function reportAttribution(href) {
  const url = new URL(href);
  const match = url.pathname.match(/^\/reports\/(\d{4}-(?:0[1-9]|1[0-2]))\/?$/);
  if (!match) return;
  const query = url.searchParams;
  const keys = ["utm_source","utm_medium","utm_campaign","utm_content"];
  if (keys.some(key => query.getAll(key).length !== 1)) return;
  const channel = query.get("utm_source");
  if (channel && Object.values(sources).includes(channel) &&
      query.get("utm_medium") === "share" && query.get("utm_campaign") === "ae_report" &&
      query.get("utm_content") === match[1]) {
    return {ae_channel: channel, ae_content: "report_" + match[1]};
  }
}

export function citationId(path) {
  const match = path.match(/^\/(reports|stats|learn|research)\/([a-z0-9-]{1,78})\/?$/);
  return match ? (match[1] === "reports" ? "report" : match[1]) + "_" + match[2] : "other";
}
