import { verifyAuditChain } from "@/lib/audit";
import { corsPreflight, json } from "@/lib/http";
import { ensureSeeded } from "@/lib/store";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function POST() {
  await ensureSeeded();
  const verification = await verifyAuditChain();
  return json({ ok: true, verification });
}
