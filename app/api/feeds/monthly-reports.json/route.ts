import { feedHandler } from "../../../../lib/serve-feed.mjs";

export const GET = feedHandler("monthly-reports.json");
export const HEAD = GET;
