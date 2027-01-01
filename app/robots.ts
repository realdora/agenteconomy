import type { MetadataRoute } from "next";

// Protocol transports and the submission form aren't search landing pages.
// Match the exact path, query variants (including ?via=...) and trailing slash.
// A bare prefix would also block unrelated names such as /api/mcp-guide.
const servicePaths = ["/api/mcp", "/api/sse", "/api/message", "/api/sources", "/api/subscribe"];
const publicAccess = { allow: "/" };

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // Named crawlers use their own group instead of inheriting "*".
      {
        userAgent: ["Googlebot", "bingbot"],
        ...publicAccess,
        disallow: servicePaths.flatMap(path => [path + "$", path + "?", path + "/"]),
      },
      { userAgent: "*", ...publicAccess },
    ],
    sitemap: "https://agenteconomy.to/sitemap.xml",
  };
}
