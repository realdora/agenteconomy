import { feedHandler } from "../../../../lib/serve-feed.mjs";

export const GET = feedHandler("coverage-extensions.json");
export const HEAD = GET;
