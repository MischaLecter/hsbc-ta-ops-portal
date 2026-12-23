import { corsPreflight, json } from "@/lib/http";
import { getSlots } from "@/lib/store";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsPreflight();
}

export async function GET() {
  const slots = await getSlots();
  return json({ ok: true, slots });
}
