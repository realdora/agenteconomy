import type { WebSourcesData } from "./web-sources";

type Feed = Pick<WebSourcesData, "x402Services" | "x402CatalogCheck" | "staleSections">;
const validTotal = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= 200_000;
const dated = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:\.\d+)?Z)?$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v.slice(0, 10);

// Same contract as the Dashboard's reportedCatalog. The legacy fallback is
// the declaration captured in a successful walk, never our count of rows.
export function bazaar(web: Feed | null) {
  const cat = web?.x402Services;
  const check = web?.x402CatalogCheck;
  const stale = web?.staleSections?.includes("x402Services") === true;
  const reported = check?.reported;
  const daily = check?.mode === "daily-v1";
  let official = null;
  if (reported === undefined) {
    if (!daily && !stale && !check?.failedScans && validTotal(cat?.reportedTotal) && dated(cat?.asOf))
      official = {total: cat.reportedTotal, asOf: cat.asOf};
  } else if (validTotal(reported?.total) && dated(reported.asOf) && dated(check?.checkedAt) &&
      Date.parse(reported.asOf) <= Date.parse(check.checkedAt) &&
      (daily || !cat || (dated(cat.asOf) && Date.parse(reported.asOf) >= Date.parse(cat.asOf))) &&
      (daily || stale || !cat || reported.total === cat.reportedTotal)) {
    official = {total: reported.total, asOf: reported.asOf};
  }

  // Both renderers use the snapshot clock, including for historical replays.
  const expired = dated(check?.checkedAt) && dated(cat?.asOf) &&
    Date.parse(check.checkedAt) - Date.parse(cat.asOf) >= 72 * 3600000;
  const share = expired ? undefined : cat?.top2ListingSharePct ?? cat?.top2SharePct;
  const reference = cat && dated(cat.asOf) && validTotal(cat.uniqueProviders) &&
    validTotal(cat.totalListings) && cat.uniqueProviders <= cat.totalListings
    ? {asOf: cat.asOf, uniqueProviders: cat.uniqueProviders,
       ...(typeof share === "number" && share >= 0 && share <= 100 ? {top2ListingSharePct: share} : {})}
    : null;
  const retained = Boolean(official && daily && check?.missingReports);
  return {official, reference, retained};
}

// The public JSON is also the audit trail. Project its two clocks into the
// tool response without overwriting the stored, independently verified rows.
export function bazaarLens(web: Feed) {
  const {official, reference, retained} = bazaar(web);
  return {source: "Coinbase x402 Bazaar", unit: "service listings", asOf: official?.asOf ?? null,
    totalListings: official?.total ?? null, reportedTotal: official?.total ?? null,
    status: retained ? "retained" : official ? "reported" : "unavailable", domainScan: reference};
}

export function lensStaleness(web: Feed) {
  const other = (web.staleSections ?? []).filter(k => k !== "x402Services");
  const {official, retained} = bazaar(web);
  return official && !retained ? other : [...other, "x402Services"];
}
