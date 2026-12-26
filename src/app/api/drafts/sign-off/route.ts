import { corsPreflight, json, readJson } from "@/lib/http";
import { signOffDraft } from "@/lib/store";
import { requireViewer, viewerActor } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function POST(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const body = await readJson(request);
  const draftId = typeof body.draftId === "string" ? body.draftId : "";
  if (!draftId) return json({ ok: false, error: "DRAFT_ID_REQUIRED" }, 400);
  const result = await signOffDraft({
    draftId,
    actor: viewerActor(identity),
  });
  if ("error" in result) return json({ ok: false, error: result.error }, result.status);
  return json({ ok: true, ...result });
}
