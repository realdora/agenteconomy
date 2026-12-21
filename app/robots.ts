import type { MetadataRoute } from "next";

// Every crawler is welcome, including AI search and training bots. One rule keeps
// them on the same terms: a bot named in its own group ignores the "*" group.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: "https://agenteconomy.to/sitemap.xml",
  };
}
