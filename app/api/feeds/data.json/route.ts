import { feedHandler } from "../../../../lib/serve-feed.mjs";

export const GET = feedHandler("data.json");
export const HEAD = GET;
