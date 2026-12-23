import { corsPreflight, json } from "@/lib/http";
import { getBacklog } from "@/lib/store";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function GET() {
  const backlog = await getBacklog();
  return json({ ok: true, ...backlog });
}
