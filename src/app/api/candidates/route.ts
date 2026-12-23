import { corsPreflight, json } from "@/lib/http";
import { getCandidates } from "@/lib/store";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function GET() {
  const candidates = await getCandidates();
  return json({ ok: true, candidates });
}
