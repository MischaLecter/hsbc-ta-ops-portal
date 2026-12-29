import { corsPreflight, json } from "@/lib/http";
import { resetDemo } from "@/lib/store";
import { requireViewer, viewerActor } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function POST(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  await resetDemo(viewerActor(identity));
  return json({
    ok: true,
    message: "Demo reset to the enterprise baseline: 4 open tasks, 0 screened, 96.2% compliance. New live Google Sheet rows move the counters again.",
  });
}
