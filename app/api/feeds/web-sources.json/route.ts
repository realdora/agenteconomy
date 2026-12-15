import { feedHandler } from "../../../../lib/serve-feed.mjs";

export const GET = feedHandler("web-sources.json");
export const HEAD = GET;
