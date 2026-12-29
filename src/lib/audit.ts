import { createHash, randomUUID } from "node:crypto";
import { GENESIS_HASH } from "./constants";
import { sql } from "./db";
import type { AuditEvent } from "./types";

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonical(item)).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(obj[key])}`).join(",")}}`;
}

export function hashEvent(input: {
  seq: number;
  eventId: string;
  occurredAt: string;
  actor: string;
  action: string;
  detail: string;
  payload: Record<string, unknown>;
  prevHash: string;
}): string {
  return createHash("sha256")
    .update(
      canonical({
        seq: input.seq,
        eventId: input.eventId,
        occurredAt: input.occurredAt,
        actor: input.actor,
        action: input.action,
        detail: input.detail,
        payload: input.payload,
        prevHash: input.prevHash,
      }),
    )
    .digest("hex");
}

export async function listAudit(): Promise<AuditEvent[]> {
  const rows = await sql<{
    seq: number;
    event_id: string;
    occurred_at: string | Date;
    actor: string;
    action: string;
    detail: string;
    payload: Record<string, unknown> | string;
    prev_hash: string;
    hash: string;
  }>("select * from audit_log order by seq asc");
  return rows.map((row) => ({
    seq: Number(row.seq),
    eventId: row.event_id,
    occurredAt: String(row.occurred_at),
    actor: row.actor,
    action: row.action,
    detail: row.detail,
    payload: typeof row.payload === "string" ? (JSON.parse(row.payload) as Record<string, unknown>) : row.payload,
    prevHash: row.prev_hash,
    hash: row.hash,
  }));
}

async function latestAuditHead(): Promise<{ seq: number; hash: string } | null> {
  const rows = await sql<{ seq: number; hash: string }>(
    "select seq, hash from audit_log order by seq desc limit 1",
  );
  const row = rows[0];
  return row ? { seq: Number(row.seq), hash: row.hash } : null;
}

export async function appendAudit(input: {
  actor: string;
  action: string;
  detail: string;
  payload?: Record<string, unknown>;
}): Promise<AuditEvent> {
  const prev = await latestAuditHead();
  const seq = (prev?.seq ?? 0) + 1;
  const eventId = `AUD-${String(seq).padStart(4, "0")}-${randomUUID().slice(0, 8)}`;
  const occurredAt = new Date().toISOString();
  const payload = input.payload ?? {};
  const prevHash = prev?.hash ?? GENESIS_HASH;
  const hash = hashEvent({
    seq,
    eventId,
    occurredAt,
    actor: input.actor,
    action: input.action,
    detail: input.detail,
    payload,
    prevHash,
  });
  await sql(
    `insert into audit_log (seq, event_id, occurred_at, actor, action, detail, payload, prev_hash, hash)
     values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9)`,
    [seq, eventId, occurredAt, input.actor, input.action, input.detail, JSON.stringify(payload), prevHash, hash],
  );
  return {
    seq,
    eventId,
    occurredAt,
    actor: input.actor,
    action: input.action,
    detail: input.detail,
    payload,
    prevHash,
    hash,
  };
}

export async function verifyAuditChain(): Promise<{
  valid: boolean;
  length: number;
  brokenAt: number | null;
  headHash: string | null;
}> {
  const events = await listAudit();
  let prevHash = GENESIS_HASH;
  for (const event of events) {
    const expected = hashEvent({
      seq: event.seq,
      eventId: event.eventId,
      occurredAt: event.occurredAt,
      actor: event.actor,
      action: event.action,
      detail: event.detail,
      payload: event.payload,
      prevHash,
    });
    if (event.prevHash !== prevHash || event.hash !== expected) {
      return { valid: false, length: events.length, brokenAt: event.seq, headHash: events.at(-1)?.hash ?? null };
    }
    prevHash = event.hash;
  }
  return { valid: true, length: events.length, brokenAt: null, headHash: events.at(-1)?.hash ?? GENESIS_HASH };
}
