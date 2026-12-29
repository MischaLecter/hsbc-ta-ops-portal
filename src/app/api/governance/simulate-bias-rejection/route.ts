import { corsPreflight, json, readJson } from "@/lib/http";
import { simulateBiasRejection } from "@/lib/store";
import { requireViewer, viewerActor } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function POST(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const body = await readJson(request);
  const candidateId = typeof body.candidateId === "string" ? body.candidateId : "CAND-104";
  const result = await simulateBiasRejection(candidateId, viewerActor(identity));
  return json(result.body, result.status);
}
