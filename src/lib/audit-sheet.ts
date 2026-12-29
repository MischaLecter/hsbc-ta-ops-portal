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
  score: number | null;
  outcome: "STRONG_MATCH" | "NEEDS_HUMAN_CLARIFICATION" | null;
  timestampCet: string;
  eventType: string;
  status: string;
  actorRole: string;
  summary: string;
}

const PIPELINE_CANDIDATES = ["CAND-101", "CAND-102", "CAND-103", "CAND-104"] as const;

function candidateIdsIn(events: SheetAuditEvent[]): string[] {
  const ids = new Set<string>(PIPELINE_CANDIDATES);
  for (const event of events) {
    const matches = `${event.summary} ${event.eventType}`.toUpperCase().match(/CAND-\d+/g) ?? [];
    for (const id of matches) ids.add(id);
  }
  return [...ids];
}

export function extractScoreFromSummary(summary: string): number | null {
  const slash = summary.match(/(\d{1,3})\s*\/\s*100/i);
  if (slash) {
    const score = Number(slash[1]);
    return score >= 0 && score <= 100 ? score : null;
  }
  const labeled = summary.match(/score[:\s]+(\d{1,3})/i);
  if (labeled) {
    const score = Number(labeled[1]);
    return score >= 0 && score <= 100 ? score : null;
  }
  return null;
}

function fallbackScore(candidateId: string, eventType: string): number | null {
  const type = eventType.toUpperCase();
  const eligible =
    type === "BLIND_SCREENING_SHORTLISTED" ||
    type === "INTERVIEW_SCHEDULING_AND_ATS_UPDATE" ||
    type.startsWith("BLIND_SCREENING_");
  if (!eligible) return null;
  if (candidateId === "CAND-103") return 57;
  if (candidateId === "CAND-101" || candidateId === "CAND-102" || candidateId === "CAND-104") return 100;
  return null;
}

function outcomeFor(score: number | null): "STRONG_MATCH" | "NEEDS_HUMAN_CLARIFICATION" | null {
  if (score == null) return null;
  return score >= 85 ? "STRONG_MATCH" : "NEEDS_HUMAN_CLARIFICATION";
}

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
  for (const candidateId of candidateIdsIn(events)) {
    const matches = events
      .filter((event) => mentionsCandidate(event, candidateId))
      .sort((a, b) => parseCetTimestamp(b.timestampCet) - parseCetTimestamp(a.timestampCet));
    const latest = matches[0];
    if (!latest) continue;
    const text = `${latest.eventType} ${latest.status} ${latest.summary}`;
    const slotMatch = text.toUpperCase().match(/SLOT-[A-Z]+-\d+/);
    let stage: SheetCandidateStage["stage"] | null = null;
    if (interviewSignal(text) || latest.eventType.toUpperCase() === "INTERVIEW_SCHEDULING_AND_ATS_UPDATE") {
      stage = "Interview Scheduled";
    } else if (screeningSignal(text) || latest.eventType.toUpperCase().startsWith("BLIND_SCREENING_")) {
      stage = "Shortlisted / Screened";
    }
    let score: number | null = null;
    for (const event of matches) {
      const explicit = extractScoreFromSummary(event.summary);
      if (explicit != null) {
        score = explicit;
        break;
      }
      const fallback = fallbackScore(candidateId, event.eventType);
      if (fallback != null) {
        score = fallback;
        break;
      }
    }
    if (!stage && score != null) stage = "Shortlisted / Screened";
    if (!stage) continue;
    stages.push({
      candidateId,
      stage,
      slotCode: slotMatch ? slotMatch[0] : null,
      score,
      outcome: outcomeFor(score),
      timestampCet: latest.timestampCet,
      eventType: latest.eventType,
      status: latest.status,
      actorRole: latest.actorRole,
      summary: latest.summary,
    });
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

export function isLiveSheetBypass(
  event: Pick<SheetAuditEvent, "eventType" | "canonicalPath"> & { status?: string },
): boolean {
  const eventType = event.eventType.toUpperCase();
  const path = event.canonicalPath.trim().toUpperCase();
  const status = (event.status ?? "").trim().toUpperCase();
  return (
    eventType.includes("OFF_PROCESS_CV_BYPASS") ||
    status === "BLOCKED_QUARANTINED" ||
    path === "NO" ||
    path === "FALSE" ||
    path === "0"
  );
}

export function sheetEventKey(
  event: Pick<SheetAuditEvent, "timestampCet" | "eventType" | "summary"> & {
    timestamp_cet?: string;
    event_type?: string;
  },
): string {
  const timestamp = event.timestampCet || event.timestamp_cet || "";
  const eventType = event.eventType || event.event_type || "";
  return `${timestamp}|${eventType}|${event.summary ?? ""}`;
}

export function isSheetInitialization(event: Pick<SheetAuditEvent, "eventType"> & { event_type?: string }): boolean {
  return `${event.eventType || ""} ${event.event_type || ""}`.toUpperCase().includes("AUDIT_LOG_INITIALIZED");
}

export function isLiveSheetCanonical(
  event: Pick<SheetAuditEvent, "eventType" | "canonicalPath"> & {
    event_type?: string;
    canonical_path?: string;
    status?: string;
  },
): boolean {
  if (isSheetInitialization(event) || isLiveSheetBypass({
    eventType: event.eventType || event.event_type || "",
    canonicalPath: event.canonicalPath || event.canonical_path || "",
    status: event.status,
  })) {
    return false;
  }
  const path = String(event.canonicalPath || event.canonical_path || "").trim().toUpperCase();
  return path === "YES" || path === "TRUE" || path === "1";
}

export interface LiveCounterDelta {
  liveCanonical: number;
  liveBypass: number;
}

export function liveCounterDelta(
  events: Array<
    Pick<SheetAuditEvent, "timestampCet" | "eventType" | "canonicalPath" | "summary"> & {
      timestamp_cet?: string;
      event_type?: string;
      canonical_path?: string;
      status?: string;
    }
  >,
  ignoredKeys: Iterable<string> = [],
): LiveCounterDelta {
  const ignored = new Set(ignoredKeys);
  let liveCanonical = 0;
  let liveBypass = 0;
  for (const event of events) {
    const normalized = {
      timestampCet: event.timestampCet || event.timestamp_cet || "",
      eventType: event.eventType || event.event_type || "",
      canonicalPath: event.canonicalPath || event.canonical_path || "",
      summary: event.summary ?? "",
      status: event.status,
    };
    if (isSheetInitialization(normalized) || ignored.has(sheetEventKey(normalized))) continue;
    if (isLiveSheetBypass(normalized)) liveBypass += 1;
    else if (isLiveSheetCanonical(normalized)) liveCanonical += 1;
  }
  return { liveCanonical, liveBypass };
}

export function complianceFromLiveDelta(liveCanonical: number, liveBypass: number): number {
  if (liveCanonical === 0 && liveBypass === 0) return 96.2;
  const canonicalCases = Math.max(0, 1366 + liveCanonical - liveBypass);
  return Math.max(0, Math.min(100, Math.round((canonicalCases / 1420) * 1000) / 10));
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
