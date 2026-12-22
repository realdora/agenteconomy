import { ServiceNote } from "../ServiceNote";
import { pageMetadata } from "@/lib/seo";
import { radarLicense, radarSource, usage } from "@/lib/dataset-rights";

export const metadata = pageMetadata(usage, "Data reuse and source licenses | AgentEconomy",
  "How to cite AgentEconomy research and check source permissions for public data, reports and web scans.");

export default function DataUsage() {
  return <ServiceNote title="Data reuse and source licenses">
    <p>Version 1 · December 21, 2026</p>
    <p>AgentEconomy compiles the feeds and research tables below. You can read them for free and cite our findings. Include AgentEconomy, the reporting period, a link to the study or feed and the original source. Identify any changes you make.</p>
    <p>Our permission to cite our work covers our own contributions. Each source retains its rights. This notice grants no blanket license to redistribute the files, resell data or reuse third-party material. For other uses, check the relevant terms or ask the rights holder. Statutory exceptions still apply.</p>
    <h2 id="web">Web and network sources</h2>
    <p>In <a href="/web-sources.json">web-sources.json</a>, <strong>standardsAdoption</strong> includes weekly counts from <a href={radarSource}>Cloudflare Radar</a>. The API data carries a <a href={radarLicense}>CC BY-NC 4.0</a> license. Credit Cloudflare, link the source and license, and describe changes. Contact Cloudflare for <a href="https://radar.cloudflare.com/about">commercial permission</a> where required.</p>
    <p>The other sections have separate sources. Market figures in <strong>agentTokens</strong> · <a href="https://www.coingecko.com/">Powered by CoinGecko</a>. Check its <a href="https://www.coingecko.com/en/api_terms">API terms</a> for display and redistribution rights. Check the original directories, model providers, developer registries and network data providers for their respective sections. The x402 token breakdown uses the activity feed below.</p>
    <h2 id="ucp">UCP adoption study</h2>
    <p>Cloudflare supplied the weekly counts under <a href={radarLicense}>CC BY-NC 4.0</a>. AgentEconomy selected the dates and calculated detection rates, averages and differences for the <a href="/research/ucp-adoption">study</a>. Preserve the <a href={radarSource}>Radar source</a>, credit, license and change notice with the data. The source license covers the Radar material only.</p>
    <h2 id="disclosures">Company disclosures</h2>
    <p>AgentEconomy summarizes dated statements in <a href="/commerce-disclosures.json">commerce-disclosures.json</a>. Cite the company and the linked release with the observation period. The source releases and their logos belong to their respective owners.</p>
    <h2 id="checkout">AI shopping study</h2>
    <p>AgentEconomy classified the disclosures and calculated comparisons in the <a href="/research/who-checked-out">checkout study</a>. Cite the edition and the linked publications for the underlying figures. We do not license the publishers’ reports or underlying transaction data.</p>
    <h2 id="activity">Public blockchain activity</h2>
    <p><a href="/data.json">data.json</a> combines protocol summaries, historical observations and query results. Preserve the query authors and references in the sources list. See <a href="https://dune.com/terms">Dune’s terms</a> and any source-specific conditions before republishing results.</p>
    <h2 id="coverage">Jobs and registrations</h2>
    <p>AgentEconomy computes the two series in <a href="/coverage-extensions.json">coverage-extensions.json</a> using Dune. Keep each series’ coverage dates and source qualifications. Check <a href="https://dune.com/terms">Dune’s terms</a> and the underlying data rights separately.</p>
    <h2 id="tempo">Tempo payment channels</h2>
    <p>AgentEconomy aggregates public Tempo contract events in <a href="/tempo-data.json">tempo-data.json</a>. Cite the network and event period. This compilation conveys no rights to a provider’s RPC service or software.</p>
    <h2 id="monthly">Monthly report evidence</h2>
    <p><a href="/monthly-reports.json">monthly-reports.json</a> contains fixed editions. Cite the month and revision, and retain the original sources for each metric. The source conditions for the contributing series continue to apply.</p>
  </ServiceNote>;
}
