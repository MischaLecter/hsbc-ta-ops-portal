import { coordinateBot2 } from "@/lib/store";
import { corsPreflight, json, readJson } from "@/lib/http";
import { requireViewer, viewerActor } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function POST(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const body = await readJson(request);
  const hiringManager = typeof body.hiringManager === "string" ? body.hiringManager : "";
  if (!hiringManager.trim()) return json({ ok: false, error: "HIRING_MANAGER_REQUIRED" }, 400);
  const result = await coordinateBot2(hiringManager, viewerActor(identity));
  if ("error" in result) return json({ ok: false, error: result.error }, result.status);
  return json({ ok: true, ...result });
}
