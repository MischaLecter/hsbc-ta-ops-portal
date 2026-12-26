import { corsPreflight, json } from "@/lib/http";
import { getBypasses, getCaseLedger, getGovernanceMetrics } from "@/lib/store";
import { requireViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function GET(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const [metrics, bypasses, ledger] = await Promise.all([getGovernanceMetrics(), getBypasses(), getCaseLedger()]);
  return json({ ok: true, metrics, bypasses, ledger });
}
