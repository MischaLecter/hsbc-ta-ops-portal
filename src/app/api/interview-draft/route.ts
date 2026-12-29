import { corsPreflight, json, readJson } from "@/lib/http";
import { createInterviewDraft } from "@/lib/store";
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
  const slotId = typeof body.slotId === "string" ? body.slotId : "";
  if (!candidateId || !slotId) return json({ ok: false, error: "CANDIDATE_ID_AND_SLOT_ID_REQUIRED" }, 400);
  const result = await createInterviewDraft({
    candidateId,
    slotId,
    actor: viewerActor(identity),
  });
  if ("error" in result) return json({ ok: false, error: result.error }, result.status);
  return json({ ok: true, ...result }, result.status);
}
