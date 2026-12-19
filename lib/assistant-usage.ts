import { AsyncLocalStorage } from "node:async_hooks";

const channels = ["chatgpt", "claude", "gemini"] as const;
type Channel = typeof channels[number] | "unknown";
type Count = {channel: Channel; tool: string; outcome: "ok" | "error"};
type Context = {channel: Channel; enqueue: (event: Count) => void};
const active = new AsyncLocalStorage<Context>();

// The URL identifies a setup path, never a verified caller. No UA fingerprinting.
export function setupChannel(url: URL): Channel {
  const values = url.searchParams.getAll("via");
  return values.length === 1 ? channels.find(k=>k===values[0]) ?? "unknown" : "unknown";
}

export function productionSink(url: URL, env: Record<string,string|undefined>, send = fetch) {
  const key = env.AE_MCP_COUNTS_KEY;
  if (env.VERCEL_ENV !== "production" || env.AE_MCP_COUNTS_ENABLED !== "1" ||
      url.origin !== "https://agenteconomy.to" || url.pathname !== "/api/mcp" ||
      !key || !/^[A-Za-z0-9_-]{32,128}$/.test(key)) return;
  return async ({channel, tool, outcome}: Count) => {
    try {
      // Only fixed path segments. No JSON-RPC payload, session ID or user headers.
      const base = "https://agenteconomy-mcp-usage.facto-sync-worker.workers.dev";
      const r = await send(base + "/v1/count/" + [channel,tool,outcome].join("/"), {
        method:"POST", headers:{Authorization:"Bearer "+key}, redirect:"error",
        cache:"no-store", signal:AbortSignal.timeout(1500),
      });
      if (!r.ok) console.warn("MCP counter unavailable",r.status);
    } catch { console.warn("MCP counter unavailable"); } // no retries or double counting
  };
}

export function withCounts<T>(url: URL, enqueue: Context["enqueue"], run: ()=>T) {
  return active.run({channel:setupChannel(url),enqueue},run);
}

// Wrap the actual tool callback, after the SDK validates arguments. A successful
// HTTP transport can still carry an MCP error. Discovery and invalid inputs never enter.
export async function counted<T>(tool: string, run: ()=>Promise<T>): Promise<T> {
  const ctx=active.getStore();
  if (!ctx) return run();
  let outcome: Count["outcome"]="error";
  try {
    const result=await run();
    if (!(result as {isError?:boolean})?.isError) outcome="ok";
    return result;
  } finally {
    try { ctx.enqueue({channel:ctx.channel,tool,outcome}); } catch { /* telemetry is optional */ }
  }
}
