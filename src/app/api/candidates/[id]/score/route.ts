import { corsPreflight, json } from "@/lib/http";
import { scoreCandidate } from "@/lib/store";
import { requireViewer, viewerActor } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  const result = await scoreCandidate(id, viewerActor(identity));
  if ("error" in result) return json({ ok: false, error: result.error }, result.status);
  return json({ ok: true, ...result });
}
