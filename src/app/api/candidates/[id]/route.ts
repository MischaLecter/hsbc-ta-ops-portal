import { corsPreflight, json } from "@/lib/http";
import { getCandidate, overlaySheetCandidateStages } from "@/lib/store";
import { requireViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  const candidate = await getCandidate(id);
  if (!candidate) return json({ ok: false, error: "CANDIDATE_NOT_FOUND" }, 404);
  const [overlaid] = await overlaySheetCandidateStages([candidate]);
  return json({ ok: true, candidate: overlaid });
}
