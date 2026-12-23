import { corsPreflight, json, readJson } from "@/lib/http";
import { scoreCandidate } from "@/lib/store";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = await readJson(request);
  const actor = typeof body.actor === "string" ? body.actor : undefined;
  const result = await scoreCandidate(id, actor);
  if ("error" in result) return json({ ok: false, error: result.error }, result.status);
  return json({ ok: true, ...result });
}
