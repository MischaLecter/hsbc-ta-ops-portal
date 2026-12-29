"use client";

export interface IncidentDetail {
  id: string;
  source: "sheet" | "local";
  title: string;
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
  hashNote?: string;
  liveBypass?: boolean;
}

function canonicalBadge(value: string): { label: string; tone: string } {
  const normalized = value.trim().toUpperCase();
  if (normalized === "YES" || normalized === "TRUE") return { label: "Canonical path", tone: "ok" };
  if (normalized === "NO" || normalized === "FALSE") return { label: "Non-canonical", tone: "bad" };
  return { label: value || "Not recorded", tone: "neutral" };
}

function piiBadges(value: string): Array<{ label: string; tone: string }> {
  const normalized = value.trim().toLowerCase();
  const badges: Array<{ label: string; tone: string }> = [];
  if (!normalized || normalized === "no" || normalized === "false" || normalized.includes("zero pii")) {
    badges.push({ label: "Zero-PII", tone: "ok" });
  }
  if (normalized.includes("quarantin")) {
    badges.push({ label: "Quarantined", tone: "warn" });
  }
  if (normalized.startsWith("true") && !normalized.includes("zero pii") && !normalized.includes("quarantin")) {
    badges.push({ label: "PII detected", tone: "bad" });
  }
  if (badges.length === 0) badges.push({ label: value || "Not recorded", tone: "neutral" });
  return badges;
}

export function AuditIncidentRow({
  incident,
  open,
  onToggle,
}: {
  incident: IncidentDetail;
  open: boolean;
  onToggle: () => void;
}) {
  const canonical = canonicalBadge(incident.canonicalPath);
  return (
    <article className={`audit-row incident-row ${incident.liveBypass ? "live-sheet-row" : ""} ${open ? "open" : ""}`}>
      <button
        type="button"
        className="incident-toggle"
        aria-expanded={open}
        onClick={onToggle}
      >
        <span className={`chevron ${open ? "open" : ""}`} aria-hidden="true">
          ▸
        </span>
        <span className="incident-toggle-copy">
          <span className="row">
            <strong>{incident.title}</strong>
            <span className="muted">{incident.timestampCet}</span>
          </span>
          <span className="incident-preview">{incident.summary}</span>
          <span className="muted">
            {incident.actorRole} · {incident.botName} · {incident.channel} · {incident.status}
          </span>
        </span>
      </button>
      <div className={`incident-panel ${open ? "open" : ""}`}>
        <div className="incident-panel-inner">
          <div className="incident-grid">
            <div>
              <span>Timestamp (CET)</span>
              <strong>{incident.timestampCet}</strong>
            </div>
            <div>
              <span>Bot</span>
              <strong>{incident.botName}</strong>
            </div>
            <div>
              <span>Initiated By / Actor</span>
              <strong>{incident.actorRole}</strong>
            </div>
            <div>
              <span>Channel</span>
              <strong>{incident.channel}</strong>
            </div>
            <div>
              <span>Event Type</span>
              <strong>{incident.eventType}</strong>
            </div>
            <div>
              <span>Tools Used</span>
              <strong>{incident.toolsUsed}</strong>
            </div>
            <div>
              <span>Canonical Path</span>
              <strong>
                {incident.canonicalPath}{" "}
                <span className={`pill ${canonical.tone}`}>{canonical.label}</span>
              </strong>
            </div>
            <div>
              <span>PII Check</span>
              <strong>
                {incident.piiDetected}{" "}
                {piiBadges(incident.piiDetected).map((badge) => (
                  <span className={`pill ${badge.tone}`} key={badge.label}>
                    {badge.label}
                  </span>
                ))}
              </strong>
            </div>
            <div>
              <span>Status</span>
              <strong>{incident.status}</strong>
            </div>
          </div>
          <div className="incident-summary">
            <span>Full Audit Summary</span>
            <p>{incident.summary}</p>
          </div>
          {incident.hashNote ? <div className="hash">{incident.hashNote}</div> : null}
        </div>
      </div>
    </article>
  );
}

export function localEventToIncident(event: {
  seq: number;
  eventId: string;
  occurredAt: string;
  actor: string;
  action: string;
  detail: string;
  prevHash: string;
  hash: string;
}): IncidentDetail {
  const action = event.action.toUpperCase();
  const deviation =
    action.includes("BYPASS") ||
    action.includes("OUTREACH") ||
    action.includes("BIAS") ||
    action.includes("OFF_PROCESS");
  const botName = event.actor.toLowerCase().includes("bot 1")
    ? "Bot 1 (TA Intake & Blind Screening)"
    : event.actor.toLowerCase().includes("bot 2")
      ? "Bot 2 (TA Coordinator & Hiring Ops)"
      : event.actor.toLowerCase().includes("bot 3")
        ? "Bot 3 (TA Governance & Process Auditor)"
        : "TA Ops Portal";
  const toolsUsed = action.includes("FOUNDRY") || action.includes("ZERO_PII")
    ? "HSBC Zero-PII Anonymizer MCP (hsbc-zero-pii), TA Ops Portal"
    : action.includes("BLIND_SCREENING")
      ? "HSBC Zero-PII Anonymizer MCP (hsbc-zero-pii), Deterministic Rubric, TA Ops Portal"
      : action.includes("INTERVIEW") || action.includes("CALENDAR")
        ? "Hiring Manager Calendar, Human Approval Queue, TA Ops Portal"
        : deviation
          ? "Quarantine Policy, SHA-256 Audit Chain, TA Ops Portal"
          : "SHA-256 Audit Chain, TA Ops Portal";
  const timestampCet = `${new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(event.occurredAt))} CET`;

  return {
    id: event.eventId,
    source: "local",
    title: `#${event.seq} · ${event.action === "AZURE_FOUNDRY_PII_REDACTION" ? "HSBC_ZERO_PII_ANONYMIZER" : event.action}`,
    timestampCet,
    botName,
    actorRole: event.actor,
    channel: "TA Ops Portal",
    eventType: event.action === "AZURE_FOUNDRY_PII_REDACTION" ? "HSBC_ZERO_PII_ANONYMIZER" : event.action,
    toolsUsed,
    canonicalPath: deviation ? "FALSE" : "YES",
    piiDetected: action.includes("BYPASS") || action.includes("OFF_PROCESS")
      ? "true (quarantined unopened; zero PII extracted)"
      : "NO",
    status: deviation ? "BLOCKED_OR_RECORDED" : "RECORDED",
    summary: event.detail
      .replace(/Simulated Azure AI Foundry/gi, "HSBC Zero-PII Anonymizer MCP")
      .replace(/Azure AI Foundry/gi, "HSBC Zero-PII Anonymizer MCP")
      .replace(/Azure Foundry/gi, "HSBC Zero-PII Anonymizer MCP"),
    hashNote: `prev ${event.prevHash}\nhash ${event.hash}`,
    liveBypass: deviation && action.includes("OFF_PROCESS"),
  };
}

export function sheetEventToIncident(
  event: {
    timestampCet?: string;
    timestamp_cet?: string;
    botName?: string;
    bot_name?: string;
    actorRole?: string;
    actor_role?: string;
    channel: string;
    eventType?: string;
    event_type?: string;
    toolsUsed?: string;
    tools_used?: string;
    canonicalPath?: string;
    canonical_path?: string;
    piiDetected?: string;
    pii_detected?: string;
    status: string;
    summary: string;
    liveBypass?: boolean;
  },
  index: number,
): IncidentDetail {
  const timestampCet = event.timestamp_cet || event.timestampCet || "";
  const eventType = event.event_type || event.eventType || "";
  return {
    id: `sheet-${timestampCet}-${eventType}-${index}`,
    source: "sheet",
    title: `Live Sheet · ${eventType}`,
    timestampCet,
    botName: event.bot_name || event.botName || "",
    actorRole: event.actor_role || event.actorRole || "",
    channel: event.channel,
    eventType,
    toolsUsed: event.tools_used || event.toolsUsed || "",
    canonicalPath: event.canonical_path || event.canonicalPath || "",
    piiDetected: event.pii_detected || event.piiDetected || "",
    status: event.status,
    summary: event.summary,
    liveBypass: Boolean(event.liveBypass),
  };
}
