import { corsPreflight, json } from "@/lib/http";
import { simulateBypass } from "@/lib/store";
import { requireViewer, viewerActor } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function POST(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const result = await simulateBypass(viewerActor(identity));
  return json({ ok: true, ...result }, result.status);
}
