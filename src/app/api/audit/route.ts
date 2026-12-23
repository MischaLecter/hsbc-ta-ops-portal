import { corsPreflight, json } from "@/lib/http";
import { getAuditPayload } from "@/lib/store";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function GET() {
  const payload = await getAuditPayload();
  return json({ ok: true, ...payload });
}
