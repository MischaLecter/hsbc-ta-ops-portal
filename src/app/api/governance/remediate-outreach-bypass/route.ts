import { corsPreflight, json, readJson } from "@/lib/http";
import { remediateOutreachBypass } from "@/lib/store";
import { requireViewer, viewerActor } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function POST(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const body = await readJson(request);
  const result = await remediateOutreachBypass(
    typeof body.bypassId === "string" ? body.bypassId : undefined,
    viewerActor(identity),
  );
  if ("error" in result) return json({ ok: false, error: result.error }, result.status);
  return json({ ok: true, ...result }, result.status);
}
