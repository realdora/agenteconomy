import { openAIProof } from "@/lib/verification";

export const dynamic = "force-dynamic";
export function GET() {
  return openAIProof(process.env.AE_OPENAI_APPS_PUBLIC_CHALLENGE);
}
