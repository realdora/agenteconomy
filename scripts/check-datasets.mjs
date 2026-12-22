import { parse } from "parse5";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { feeds } from "../lib/public-feeds.mjs";

const origin = "https://agenteconomy.to";
const list = value => value == null ? [] : [value].flat();
const hasType = (obj, type) => list(obj?.["@type"]).includes(type);
const https = value => typeof value === "string" && URL.canParse(value) && new URL(value).protocol === "https:";

// Inspect the final HTML (including nested DataCatalog and @graph entries).
// No network, crawler, API keys or production feeds are needed.
export function checkDatasets(pages, expected = []) {
  const anchors = new Set(), found = new Set(), errors = [], rows = [], downloads = new Map();
  for (const [path, html] of pages) {
    const walk = data => {
      if (!data || typeof data !== "object") return;
      if (hasType(data, "Dataset")) rows.push({ path, data });
      Object.values(data).forEach(walk);
    };
    const visit = node => {
      const attr = name => node.attrs?.find(a => a.name === name)?.value;
      if (attr("id")) anchors.add(origin + path + "#" + attr("id"));
      if (node.tagName === "script" && attr("type") === "application/ld+json") {
        try { walk(JSON.parse(node.childNodes.map(n => n.value).join(""))); }
        catch { errors.push(path + " invalid JSON-LD"); }
      }
      if (path.startsWith("/research/") && node.tagName === "a" && attr("href")) {
        const url = new URL(attr("href"), origin + path);
        if (url.pathname.endsWith(".csv")) downloads.set(path + " " + url.href, false);
      }
      node.childNodes?.forEach(visit);
    };
    visit(parse(html));
  }
  for (const { path, data } of rows) {
    const issue = field => errors.push(path + " · " + (data.name || "Dataset") + " · " + field);
    if (!data.name?.trim()) issue("name");
    if (typeof data.description !== "string" || data.description.trim().length < 50 || data.description.length > 5000) issue("description");
    if (!list(data.creator).some(c => (hasType(c,"Organization") || hasType(c,"Person")) && c.name?.trim())) issue("creator");
    if (!https(data.license) || (new URL(data.license).origin === origin &&
      (!data.license.startsWith(origin + "/data/usage-v1#") || !anchors.has(data.license)))) issue("license");
    for (const item of list(data.distribution)) {
      if (!https(item.contentUrl)) issue("distribution");
      const key = path + " " + item.contentUrl;
      found.add(key);
      if (downloads.has(key) && item.encodingFormat === "text/csv") downloads.set(key, true);
    }
  }
  for (const [key, linked] of downloads) if (!linked) errors.push("No matching Dataset for " + key);
  for (const key of expected) if (!found.has(key)) errors.push("Missing Dataset distribution " + key);
  if (!rows.length) errors.push("No Dataset found");
  if (errors.length) throw Error(errors.join("\n"));
  return { pages: pages.size, datasets: rows.length, csv: downloads.size };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = ".next/server/app", pages = new Map();
  const expected = [...feeds.keys()].map(file => "/data " + origin + "/" + file);
  for (const file of readdirSync(root, { recursive: true })) {
    if (file.endsWith(".html")) pages.set("/" + file.slice(0,-5), readFileSync(join(root,file),"utf8"));
    if (file.startsWith("research/") && file.endsWith("/evidence.csv.body")) {
      const route = "/" + file.slice(0,-5);
      expected.push(route.slice(0,-"/evidence.csv".length) + " " + origin + route);
    }
  }
  console.log("Dataset audit", checkDatasets(pages, expected));
}
