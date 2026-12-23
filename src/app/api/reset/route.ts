import { corsPreflight, json, readJson } from "@/lib/http";
import { resetDemo } from "@/lib/store";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function POST(request: Request) {
  const body = await readJson(request);
  const actor = typeof body.actor === "string" ? body.actor : "TA Ops";
  await resetDemo(actor);
  return json({
    ok: true,
    message: "Demo reset to clean pre-seeded state: 4 open tasks, 0 screened, 100% compliance, 0 bypasses.",
  });
}
