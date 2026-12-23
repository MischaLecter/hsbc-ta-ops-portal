import { corsPreflight, json, readJson } from "@/lib/http";
import { simulateBiasRejection } from "@/lib/store";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function POST(request: Request) {
  const body = await readJson(request);
  const candidateId = typeof body.candidateId === "string" ? body.candidateId : "CAND-104";
  const actor = typeof body.actor === "string" ? body.actor : undefined;
  const result = await simulateBiasRejection(candidateId, actor);
  return json(result.body, result.status);
}
