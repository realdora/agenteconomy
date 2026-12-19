import { registryProof } from "@/lib/verification";
export const dynamic = "force-dynamic";
export function GET(){return registryProof(process.env.AE_MCP_REGISTRY_PUBLIC_KEY)}
