import { fetchAuditSheet } from "@/lib/audit-sheet";
import { corsPreflight, json } from "@/lib/http";
import { requireViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function GET(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const payload = await fetchAuditSheet();
  return json(payload, payload.ok ? 200 : 200);
}
