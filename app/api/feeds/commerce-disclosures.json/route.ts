import { feedHandler } from "../../../../lib/serve-feed.mjs";

export const GET = feedHandler("commerce-disclosures.json");
export const HEAD = GET;
