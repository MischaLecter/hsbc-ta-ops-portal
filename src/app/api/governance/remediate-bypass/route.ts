import { corsPreflight, json, readJson } from "@/lib/http";
import { remediateBypass } from "@/lib/store";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function POST(request: Request) {
  const body = await readJson(request);
  const result = await remediateBypass(
    typeof body.bypassId === "string" ? body.bypassId : undefined,
    typeof body.actor === "string" ? body.actor : undefined,
  );
  if ("error" in result) return json({ ok: false, error: result.error }, result.status);
  return json({ ok: true, ...result }, result.status);
}
