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
  liveBypass: boolean;
}

export interface AuditSheetPayload {
  ok: boolean;
  events: SheetAuditEvent[];
  fetchedAt: string;
  fetchedAtCet: string;
  liveBypassCount: number;
  error?: string;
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
    const event: SheetAuditEvent = {
      timestampCet: value("timestamp_cet"),
      botName: value("bot_name"),
      actorRole: value("actor_role"),
      channel: value("channel"),
      eventType: value("event_type"),
      toolsUsed: value("tools_used"),
      canonicalPath: value("canonical_path"),
      piiDetected: value("pii_detected"),
      status: value("status"),
      summary: value("summary"),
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
    };
  } catch {
    return {
      ok: false,
      events: [],
      fetchedAt,
      fetchedAtCet,
      liveBypassCount: 0,
      error: "Google Sheet is temporarily unreachable or not yet public",
    };
  }
}
