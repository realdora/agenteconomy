import { timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";

export const channels = ["chatgpt","claude","gemini","unknown"];
export const toolNames = ["list_feeds","get_statistic","get_monthly_report","get_coverage","list_protocols",
  "get_protocol","get_off_chain","get_commerce_disclosures","get_data_freshness"];

const reply = status => new Response(null,{status,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex"}});
export async function receive(request,env) {
  if (request.method!=="POST") return reply(400);
  const key=env.AE_MCP_COUNTS_KEY;
  if (!key || !/^[A-Za-z0-9_-]{32,128}$/.test(key)) return reply(503);
  const got=Buffer.from(request.headers.get("authorization")||""), expected=Buffer.from("Bearer "+key);
  if(got.length!==expected.length || !timingSafeEqual(got,expected)) return reply(403);
  // A zero-byte POST can still have a ReadableStream at the Workers edge.
  // Inspect it only after authentication. Stop at the first nonempty chunk.
  if (request.body !== null) {
    const reader = request.body.getReader();
    try {
      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        if (value.byteLength > 0) return reply(400);
      }
    } catch { return reply(400); }
    finally { reader.releaseLock(); }
  }
  const url=new URL(request.url);
  const matches=/^\/v1\/count\/([a-z]+)\/([a-z_]+)\/(ok|error)$/.exec(url.pathname);
  if(url.search || !matches || !channels.includes(matches[1]) || !toolNames.includes(matches[2])) return reply(404);
  const [,channel,tool,outcome]=matches;
  try {
    env.COUNTS.writeDataPoint({indexes:[channel],blobs:[channel,tool,outcome],doubles:[1]});
    return reply(204);
  } catch {return reply(503)}
}
export default {fetch:receive};
