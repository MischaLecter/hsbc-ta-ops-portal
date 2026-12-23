import { corsPreflight, json, readJson } from "@/lib/http";
import { simulateBypass } from "@/lib/store";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function POST(request: Request) {
  const body = await readJson(request);
  const actor = typeof body.actor === "string" ? body.actor : undefined;
  const result = await simulateBypass(actor);
  return json({ ok: true, ...result }, result.status);
}
