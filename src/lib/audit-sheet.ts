export const AUDIT_SHEET_CSV_URL =
  "https://docs.google.com/spreadsheets/d/1aTSvzkUT-Qr1s7SHMPdFW5NWFhbReFOqpgGCS8Nw96o/export?format=csv";

const MAX_CSV_BYTES = 1_000_000;

export interface SheetAuditEvent {
  timestampCet: string;
  botName: string;
  actorRole: string;
  channel: string;
  eventType: string;
  toolsUsed: string;
  canonicalPath: string;
  piiDetected: string;
  status: string;
  summary: string;
  timestamp_cet: string;
  bot_name: string;
  actor_role: string;
  event_type: string;
  tools_used: string;
  canonical_path: string;
  pii_detected: string;
  liveBypass: boolean;
}

export interface AuditSheetPayload {
  ok: boolean;
  events: SheetAuditEvent[];
  fetchedAt: string;
  fetchedAtCet: string;
  liveBypassCount: number;
  candidateStages: SheetCandidateStage[];
  error?: string;
}

export interface SheetCandidateStage {
  candidateId: string;
  stage: "Interview Scheduled" | "Shortlisted / Screened";
  slotCode: string | null;
  timestampCet: string;
  eventType: string;
  status: string;
  actorRole: string;
  summary: string;
}

const PIPELINE_CANDIDATES = ["CAND-101", "CAND-102", "CAND-103", "CAND-104"] as const;

function parseCetTimestamp(value: string): number {
  const cleaned = value.replace(/\s*CET\s*$/i, "").trim().replace(" ", "T");
  const parsed = Date.parse(`${cleaned}+01:00`);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function mentionsCandidate(event: SheetAuditEvent, candidateId: string): boolean {
  const haystack = `${event.summary} ${event.eventType}`.toUpperCase();
  return haystack.includes(candidateId.toUpperCase());
}

function interviewSignal(text: string): boolean {
  const value = text.toLowerCase();
  return (
    value.includes("interview scheduled") ||
    value.includes("interview") ||
    value.includes("slot-") ||
    value.includes("scheduled") ||
    value.includes("calendar")
  );
}

function screeningSignal(text: string): boolean {
  const value = text.toLowerCase();
  return (
    value.includes("shortlisted") ||
    value.includes("blind screening") ||
    value.includes("screened") ||
    value.includes("anonymized")
  );
}

export function deriveCandidateStages(events: SheetAuditEvent[]): SheetCandidateStage[] {
  const stages: SheetCandidateStage[] = [];
  for (const candidateId of PIPELINE_CANDIDATES) {
    const matches = events
      .filter((event) => mentionsCandidate(event, candidateId))
      .sort((a, b) => parseCetTimestamp(b.timestampCet) - parseCetTimestamp(a.timestampCet));
    const latest = matches[0];
    if (!latest) continue;
    const text = `${latest.eventType} ${latest.status} ${latest.summary}`;
    const slotMatch = text.toUpperCase().match(/SLOT-[A-Z]+-\d+/);
    if (interviewSignal(text)) {
      stages.push({
        candidateId,
        stage: "Interview Scheduled",
        slotCode: slotMatch ? slotMatch[0] : null,
        timestampCet: latest.timestampCet,
        eventType: latest.eventType,
        status: latest.status,
        actorRole: latest.actorRole,
        summary: latest.summary,
      });
    } else if (screeningSignal(text)) {
      stages.push({
        candidateId,
        stage: "Shortlisted / Screened",
        slotCode: slotMatch ? slotMatch[0] : null,
        timestampCet: latest.timestampCet,
        eventType: latest.eventType,
        status: latest.status,
        actorRole: latest.actorRole,
        summary: latest.summary,
      });
    }
  }
  return stages;
}

function cetNow(date = new Date()): string {
  return `${new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date)} CET`;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((entry) => entry.some((value) => value.trim()));
}

export function isLiveSheetBypass(event: Pick<SheetAuditEvent, "eventType" | "canonicalPath">): boolean {
  const eventType = event.eventType.toUpperCase();
  const path = event.canonicalPath.trim().toUpperCase();
  return eventType.includes("OFF_PROCESS_CV_BYPASS") || path === "NO" || path === "FALSE";
}

export function parseAuditSheetCsv(text: string): SheetAuditEvent[] {
  const rows = parseCsv(text);
  if (rows.length === 0) return [];
  const header = rows[0].map((value) => value.trim().toLowerCase());
  const index = (name: string) => header.indexOf(name);
  const required = [
    "timestamp_cet",
    "bot_name",
    "actor_role",
    "channel",
    "event_type",
    "tools_used",
    "canonical_path",
    "pii_detected",
    "status",
    "summary",
  ];
  if (required.some((name) => index(name) < 0)) {
    throw new Error("Google Sheet CSV is missing required audit columns");
  }
  return rows.slice(1).map((row) => {
    const value = (name: string) => (row[index(name)] ?? "").trim();
    const timestampCet = value("timestamp_cet");
    const botName = value("bot_name");
    const actorRole = value("actor_role");
    const channel = value("channel");
    const eventType = value("event_type");
    const toolsUsed = value("tools_used");
    const canonicalPath = value("canonical_path");
    const piiDetected = value("pii_detected");
    const status = value("status");
    const summary = value("summary");
    const event: SheetAuditEvent = {
      timestampCet,
      botName,
      actorRole,
      channel,
      eventType,
      toolsUsed,
      canonicalPath,
      piiDetected,
      status,
      summary,
      timestamp_cet: timestampCet,
      bot_name: botName,
      actor_role: actorRole,
      event_type: eventType,
      tools_used: toolsUsed,
      canonical_path: canonicalPath,
      pii_detected: piiDetected,
      liveBypass: false,
    };
    event.liveBypass = isLiveSheetBypass(event);
    return event;
  });
}

function allowedSheetHost(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "docs.google.com" || host.endsWith(".google.com") || host.endsWith(".googleusercontent.com");
  } catch {
    return false;
  }
}

export async function fetchAuditSheet(): Promise<AuditSheetPayload> {
  const fetchedAt = new Date().toISOString();
  const fetchedAtCet = cetNow();
  try {
    const response = await fetch(AUDIT_SHEET_CSV_URL, {
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
      headers: { accept: "text/csv,text/plain,*/*" },
    });
    if (!response.ok || !allowedSheetHost(response.url || AUDIT_SHEET_CSV_URL)) {
      return {
        ok: false,
        events: [],
        fetchedAt,
        fetchedAtCet,
        liveBypassCount: 0,
        candidateStages: [],
        error: "Google Sheet is temporarily unreachable or not yet public",
      };
    }
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > MAX_CSV_BYTES) {
      return {
        ok: false,
        events: [],
        fetchedAt,
        fetchedAtCet,
        liveBypassCount: 0,
        candidateStages: [],
        error: "Google Sheet export exceeded the safe size limit",
      };
    }
    const text = new TextDecoder("utf-8").decode(buffer);
    if (text.trim().startsWith("<")) {
      return {
        ok: false,
        events: [],
        fetchedAt,
        fetchedAtCet,
        liveBypassCount: 0,
        candidateStages: [],
        error: "Google Sheet is temporarily unreachable or not yet public",
      };
    }
    const events = parseAuditSheetCsv(text);
    return {
      ok: true,
      events,
      fetchedAt,
      fetchedAtCet,
      liveBypassCount: events.filter((event) => event.liveBypass).length,
      candidateStages: deriveCandidateStages(events),
    };
  } catch {
    return {
      ok: false,
      events: [],
      fetchedAt,
      fetchedAtCet,
      liveBypassCount: 0,
      candidateStages: [],
      error: "Google Sheet is temporarily unreachable or not yet public",
    };
  }
}
