import { verifyAuditChain } from "@/lib/audit";
import { corsPreflight, json } from "@/lib/http";
import { ensureSeeded } from "@/lib/store";
import { requireViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function POST(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  await ensureSeeded();
  const verification = await verifyAuditChain();
  return json({ ok: true, verification });
}
