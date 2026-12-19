import { feedHandler } from "../../../../lib/serve-feed.mjs";

export const GET = feedHandler("tempo-data.json");
export const HEAD = GET;
