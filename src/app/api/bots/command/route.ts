import { runBotCommand } from "@/lib/bots";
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
  const botId = typeof body.botId === "string" ? body.botId : "";
  const command = typeof body.command === "string" ? body.command : "";
  if (!botId || !command.trim()) return json({ ok: false, error: "BOT_ID_AND_COMMAND_REQUIRED" }, 400);
  const hiringManager = typeof body.hiringManager === "string" ? body.hiringManager : undefined;
  const result = await runBotCommand(botId, command, viewerActor(identity), hiringManager);
  return json(result, result.status);
}
