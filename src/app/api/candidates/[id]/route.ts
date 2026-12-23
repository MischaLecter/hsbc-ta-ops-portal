import { corsPreflight, json } from "@/lib/http";
import { getCandidate } from "@/lib/store";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const candidate = await getCandidate(id);
  if (!candidate) return json({ ok: false, error: "CANDIDATE_NOT_FOUND" }, 404);
  return json({ ok: true, candidate });
}
