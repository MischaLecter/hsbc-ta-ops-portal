import { requireIdentity } from "../../cursor/identity";

export async function requireViewer(request: Request) {
  return requireIdentity(request);
}

export function viewerActor(identity: { kind: string; name: string }): string {
  const name = identity.name.trim();
  if (name) return name;
  return identity.kind === "key" ? "Authorized API caller" : "Signed-in viewer";
}
