// Every link to the dashboard uses this address. Paired previews can point it at
// the matching dashboard preview; any other value falls back to production.
const previewDashboard = process.env.NEXT_PUBLIC_DASHBOARD_PREVIEW ?? "";
export const DASHBOARD_URL = process.env.AE_USE_STAGED_FEEDS === "1" && previewDashboard === "http://127.0.0.1:5189"
  ? previewDashboard : /^https:\/\/agenteconomy-dash-v2-[a-z0-9-]+\.vercel\.app$/.test(previewDashboard)
  ? previewDashboard : "https://dashboard.agenteconomy.to";

export const CHATGPT_PLUGIN_URL = "https://chatgpt.com/plugins/plugin_asdk_app_6b2720c67d588191aafff10bfaa31178";
