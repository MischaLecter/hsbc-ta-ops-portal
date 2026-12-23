import { corsPreflight, json } from "@/lib/http";
import { getDrafts } from "@/lib/store";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function GET() {
  const drafts = await getDrafts();
  return json({ ok: true, drafts });
}
