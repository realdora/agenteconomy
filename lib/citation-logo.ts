import coinbase from "@/public/edition/coinbase-institutional.svg";

// The former black mark used the same public path. Let Next fingerprint the
// artwork so returning visitors and the preload always request this revision.
export function citationLogo(file: string): string {
  return file === "coinbase-institutional.svg" ? coinbase.src : `/edition/${file}`;
}
