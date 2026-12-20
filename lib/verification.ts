// Public challenges only. Leave paths unavailable until the relevant account
// owner supplies a real challenge. Never load a private key in the website.
const headers = {"Cache-Control":"no-store", "X-Robots-Tag":"noindex"};
const missing = () => new Response(null,{status:404,headers});

export function googleProof(value?: string) {
  try {
    const tokens = JSON.parse(value || "{}").verification_tokens;
    if (!Array.isArray(tokens) || !tokens.length || tokens.length>16 ||
      !tokens.every(t=>typeof t==="string" && /^[A-Za-z0-9._~+\/=-]{1,2048}$/.test(t))) return missing();
    return Response.json({verification_tokens:tokens},{headers});
  } catch {return missing()}
}
export function registryProof(publicKey?: string) {
  if (!publicKey || !/^[a-zA-Z0-9+/]{43}=$/.test(publicKey) ||
    Buffer.from(publicKey,"base64").toString("base64")!==publicKey) return missing();
  return new Response("v=MCPv1; k=ed25519; p="+publicKey+"\n",{headers:{...headers,"Content-Type":"text/plain; charset=utf-8"}});
}

// OpenAI expects a single public challenge byte for byte, without a newline.
export function openAIProof(token?: string) {
  if (!token || !/^[A-Za-z0-9_-]{32,128}$/.test(token)) return missing();
  return new Response(token, {headers:{...headers,"Content-Type":"text/plain; charset=utf-8"}});
}
