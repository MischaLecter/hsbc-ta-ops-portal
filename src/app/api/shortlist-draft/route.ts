import { corsPreflight, json, readJson } from "@/lib/http";
import { createShortlistDraft } from "@/lib/store";
import { requireViewer, viewerActor } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function POST(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const body = await readJson(request);
  const candidateId = typeof body.candidateId === "string" ? body.candidateId : "";
  if (!candidateId) return json({ ok: false, error: "CANDIDATE_ID_REQUIRED" }, 400);
  const result = await createShortlistDraft({
    candidateId,
    actor: viewerActor(identity),
    rationale: typeof body.rationale === "string" ? body.rationale : undefined,
  });
  if ("error" in result) return json({ ok: false, error: result.error }, result.status);
  return json({ ok: true, ...result }, result.status);
}
