import { corsPreflight, json, readJson } from "@/lib/http";
import { signOffDraft } from "@/lib/store";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function POST(request: Request) {
  const body = await readJson(request);
  const draftId = typeof body.draftId === "string" ? body.draftId : "";
  if (!draftId) return json({ ok: false, error: "DRAFT_ID_REQUIRED" }, 400);
  const result = await signOffDraft({
    draftId,
    actor: typeof body.actor === "string" ? body.actor : undefined,
  });
  if ("error" in result) return json({ ok: false, error: result.error }, result.status);
  return json({ ok: true, ...result });
}
