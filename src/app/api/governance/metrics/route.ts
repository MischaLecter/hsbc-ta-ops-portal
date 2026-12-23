import { corsPreflight, json } from "@/lib/http";
import { getBypasses, getGovernanceMetrics } from "@/lib/store";
import { requireViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function GET(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const [metrics, bypasses] = await Promise.all([getGovernanceMetrics(), getBypasses()]);
  return json({ ok: true, metrics, bypasses });
}
