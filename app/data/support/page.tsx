import { ServiceNote } from "../ServiceNote";
import { pageMetadata } from "@/lib/seo";

export const metadata = {
  ...pageMetadata("/data/support", "Assistant support | AgentEconomy",
    "Get help connecting an AI assistant to AgentEconomy or checking a figure against its source."),
  robots: { index: false, follow: true },
};

export default function DataSupport() {
  return <ServiceNote title="Assistant support">
    <p>Need help with AgentEconomy? Email <a href="mailto:dora@dorajiang.com">dora@dorajiang.com</a> with the name of your assistant and a short description of the problem.</p>
    <h2>Connecting your assistant</h2>
    <p>Follow the <a href="/data#mcp">setup guide</a> for your assistant. Once connected, try asking for the dates covered by the latest monthly report. AgentEconomy provides public data. It cannot access your accounts or send payments.</p>
    <h2>Checking an answer</h2>
    <p>If a figure looks wrong, include the metric, date range and public source link in your email. The <a href="/methodology">methodology</a> explains how we count activity. Please leave out private conversations, credentials and account details.</p>
  </ServiceNote>;
}
