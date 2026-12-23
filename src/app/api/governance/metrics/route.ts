import { corsPreflight, json } from "@/lib/http";
import { getBypasses, getGovernanceMetrics } from "@/lib/store";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function GET() {
  const [metrics, bypasses] = await Promise.all([getGovernanceMetrics(), getBypasses()]);
  return json({ ok: true, metrics, bypasses });
}
