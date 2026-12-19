import { googleProof } from "@/lib/verification";
export const dynamic = "force-dynamic";
export function GET(){return googleProof(process.env.AE_GOOGLE_CONNECTED_PUBLIC_CHALLENGE)}
