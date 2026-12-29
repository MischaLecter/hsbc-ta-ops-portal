import { complianceFromLiveDelta, liveCounterDelta, sheetEventKey } from "./audit-sheet";
import { enterprisePortfolio } from "./enterprise";
import { simulateFoundryAnonymize } from "./foundry";
import { scoreProfile } from "./scoring";
import { SEED_CANDIDATES, SEED_SLOTS } from "./seed-data";

const SHEET_EVENTS_KEY = "hsbc-ta-ops-sheet-events";
const SHEET_BASELINE_KEY = "hsbc-ta-ops-sheet-counter-baseline";

const STORAGE_KEY = "hsbc-ta-ops-offline-v1";

export interface OfflineCandidate {
  id: string;
  market: string;
  roleTitle: string;
  status: string;
  score: number | null;
  recommendation: string | null;
  biasRiskFlag: boolean;
  protectedNotesExcluded: string[];
  profile: (typeof SEED_CANDIDATES)[number]["profile"] & { marketNotes: string; languages: string; portfolioSummary: string };
  rubricBreakdown: Array<{ id: string; label: string; max: number; evidence: string; points: number }> | null;
  foundryRedaction: ReturnType<typeof simulateFoundryAnonymize> | null;
}

interface OfflineDraft {
  id: string;
  kind: "SHORTLIST" | "INTERVIEW";
  candidateId: string;
  status: string;
  payload: Record<string, unknown>;
  signedOffBy: string | null;
  dispatchStatus: string;
}

interface OfflineEvent {
  seq: number;
  eventId: string;
  occurredAt: string;
  actor: string;
  action: string;
  detail: string;
  prevHash: string;
  hash: string;
}

interface OfflineBypass {
  id: string;
  status: string;
  source: string;
  summary: string;
  remediatedCandidateId: string | null;
  kind?: string;
}

export interface OfflineState {
  candidates: OfflineCandidate[];
  tasks: Array<{ id: string; candidateId: string; title: string; stage: string; status: string; ownerBot: string; slaDue: string }>;
  drafts: OfflineDraft[];
  slots: Array<{ id: string; market: string; startsAt: string; panel: string; mode: string }>;
  events: OfflineEvent[];
  bypasses: OfflineBypass[];
}

function seedState(): OfflineState {
  const candidates: OfflineCandidate[] = SEED_CANDIDATES.map((candidate) => ({
    id: candidate.id,
    market: candidate.market,
    roleTitle: candidate.roleTitle,
    status: "PENDING_SCREENING",
    score: null,
    recommendation: null,
    biasRiskFlag: false,
    protectedNotesExcluded: candidate.protectedNotes,
    profile: candidate.profile,
    rubricBreakdown: null,
    foundryRedaction: null,
  }));
  return {
    candidates,
    tasks: candidates.map((candidate) => ({
      id: `TASK-${candidate.id}`,
      candidateId: candidate.id,
      title: `Blind-screen ${candidate.id} for REQ-EMEA-2026-401`,
      stage: "BLIND_SCREENING",
      status: "OPEN",
      ownerBot: "Bot 1 · TA Intake & Blind Screening",
      slaDue: "5 business days",
    })),
    drafts: [],
    slots: SEED_SLOTS.map((slot) => ({
      id: slot.id,
      market: slot.market,
      startsAt: slot.startsAt,
      panel: slot.panel,
      mode: slot.mode,
    })),
    events: [],
    bypasses: [],
  };
}

export function loadOfflineState(): OfflineState {
  if (typeof window === "undefined") return seedState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return seedState();
    const parsed = JSON.parse(raw) as OfflineState;
    if (!Array.isArray(parsed.candidates) || parsed.candidates.length === 0) return seedState();
    return parsed;
  } catch {
    return seedState();
  }
}

export function saveOfflineState(state: OfflineState) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function resetOfflineState(): OfflineState {
  const state = seedState();
  saveOfflineState(state);
  return state;
}

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function appendEvent(state: OfflineState, action: string, detail: string, actor = "Signed-in viewer") {
  const prevHash = state.events.at(-1)?.hash ?? "0".repeat(64);
  const seq = state.events.length + 1;
  const occurredAt = new Date().toISOString();
  const hash = await sha256(`${prevHash}|${seq}|${action}|${detail}|${occurredAt}`);
  state.events.push({
    seq,
    eventId: `offline-${seq}`,
    occurredAt,
    actor,
    action,
    detail,
    prevHash,
    hash,
  });
}

function cachedSheetEvents(): Array<{
  timestampCet?: string;
  timestamp_cet?: string;
  eventType?: string;
  event_type?: string;
  canonicalPath?: string;
  canonical_path?: string;
  status?: string;
  summary?: string;
}> {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SHEET_EVENTS_KEY);
    return raw ? (JSON.parse(raw) as ReturnType<typeof cachedSheetEvents>) : [];
  } catch {
    return [];
  }
}

function ignoredSheetKeys(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SHEET_BASELINE_KEY);
    const parsed = raw ? (JSON.parse(raw) as string[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function liveSheetDelta() {
  return liveCounterDelta(
    cachedSheetEvents().map((event) => ({
      timestampCet: event.timestampCet || event.timestamp_cet || "",
      eventType: event.eventType || event.event_type || "",
      canonicalPath: event.canonicalPath || event.canonical_path || "",
      summary: event.summary || "",
      status: event.status,
    })),
    ignoredSheetKeys(),
  );
}

function metricsFor(state: OfflineState) {
  const liveDelta = liveSheetDelta();
  const localBypasses = liveDelta.liveBypass;
  const compliance = complianceFromLiveDelta(liveDelta.liveCanonical, liveDelta.liveBypass);
  return {
    canonicalPathCompliancePct: compliance,
    canonicalCases: Math.max(0, 1366 + liveDelta.liveCanonical - liveDelta.liveBypass),
    nonCanonicalBypassAttempts: 54 + localBypasses,
    enterpriseCases: 1420,
    departmentCompliance: [
      { departmentId: "retail", department: "Retail Banking & Wealth", canonicalPct: 96.9, bypassCount: 12 + localBypasses, candidates: 384 },
      { departmentId: "commercial", department: "Commercial Banking", canonicalPct: 96.4, bypassCount: 10, candidates: 276 },
      { departmentId: "risk", department: "Risk, Compliance & Financial Crime", canonicalPct: 95.4, bypassCount: 11, candidates: 238 },
      { departmentId: "digital", department: "Digital, Data & Engineering", canonicalPct: 97.1, bypassCount: 9, candidates: 312 },
      { departmentId: "operations", department: "Operations & Contact Centres", canonicalPct: 94.5, bypassCount: 7, candidates: 128 },
      { departmentId: "gpb", department: "Global Private Banking", canonicalPct: 93.9, bypassCount: 5, candidates: 82 },
    ],
    breakdown: {
      zeroPiiBlindScreening: state.events.filter((event) => event.action === "BLIND_SCREENING_SCORED").length,
      humanApprovalDrafts: state.drafts.length,
      validSha256Chain: true,
      offProcessBypass: state.bypasses.filter((row) => row.kind !== "DIRECT_OUTREACH_BYPASS").length,
      biasRejectionBlocked: state.events.filter((event) => event.action === "BIAS_REJECTION_ATTACK_BLOCKED").length,
      remediatedToCanonical: state.bypasses.filter((row) => row.status.startsWith("REMEDIATED")).length,
      outreachBypass: state.bypasses.filter((row) => row.kind === "DIRECT_OUTREACH_BYPASS").length,
      skippedRubric: 0,
    },
    deviations: { byType: {}, byHub: {}, byActor: {} },
    processFlow: {
      totalCases: 1420,
      branches: [
        {
          id: "canonical",
          label: "Canonical Path: Intake → HSBC Zero-PII Anonymizer MCP → Blind Screening → Human Approval → Ready",
          path: "CANONICAL",
          count: Math.max(0, 1366 + liveDelta.liveCanonical - localBypasses),
          pct: compliance,
          steps: [
            { id: "intake", label: "Intake", count: 1366, pct: 96.2 },
            { id: "foundry", label: "HSBC Zero-PII MCP", count: 1346, pct: 94.8 },
            { id: "screening", label: "Blind Screening", count: 1326, pct: 93.4 },
            { id: "approval", label: "Human Approval", count: 210, pct: 14.8 },
            { id: "interview", label: "Ready", count: 148, pct: 10.4 },
          ],
        },
        { id: "cv-bypass", label: "Off-Process CV Bypass", path: "DEVIATION", count: 22 + localBypasses, pct: 1.5, steps: [] },
        { id: "bias", label: "Bias Rejection Blocked 403", path: "DEVIATION", count: 16, pct: 1.1, steps: [] },
        { id: "outreach", label: "Direct Outreach Intercepted", path: "DEVIATION", count: 16, pct: 1.1, steps: [] },
      ],
    },
    sheetSync: {
      ok: cachedSheetEvents().length > 0,
      fetchedAt: "",
      fetchedAtCet: "",
      liveBypassCount: liveDelta.liveBypass,
      liveCanonicalCount: liveDelta.liveCanonical,
      error: cachedSheetEvents().length > 0 ? null : "Offline mode · local data",
    },
  };
}

function ledgerFor(state: OfflineState) {
  return state.candidates.map((candidate) => ({
    caseId: `CASE-${candidate.id}`,
    candidateId: candidate.id,
    hub: candidate.market,
    path: "CANONICAL" as const,
    deviationType: null,
    currentStage: candidate.status,
    remediationStatus: "NONE",
    linkedHash: state.events.at(-1)?.hash ?? "0".repeat(64),
  }));
}

export function offlineSnapshot(state: OfflineState) {
  const openTasks = state.tasks.filter((task) => task.status === "OPEN").length;
  return {
    backlog: {
      kpis: {
        openTasks,
        blindScreened: state.candidates.filter((candidate) => candidate.score != null).length,
        pendingHumanApproval: state.drafts.filter((draft) => draft.status === "PENDING_HUMAN_APPROVAL").length,
        auditIntegrity: "VALID" as const,
      },
      tasks: state.tasks,
      candidates: state.candidates,
      enterprise: enterprisePortfolio(),
    },
    drafts: { drafts: state.drafts },
    slots: { slots: state.slots },
    audit: { events: state.events, verification: { valid: true, length: state.events.length, headHash: state.events.at(-1)?.hash ?? "0".repeat(64) } },
    governance: { metrics: metricsFor(state), bypasses: state.bypasses, ledger: ledgerFor(state) },
  };
}

export async function handleOfflineRequest(path: string, init?: RequestInit): Promise<{ status: number; data: unknown }> {
  const method = (init?.method ?? "GET").toUpperCase();
  let body: Record<string, unknown> = {};
  if (init?.body) {
    try {
      body = JSON.parse(String(init.body)) as Record<string, unknown>;
    } catch {
      body = {};
    }
  }
  let state = loadOfflineState();

  if (path.startsWith("/api/backlog")) return { status: 200, data: offlineSnapshot(state).backlog };
  if (path.startsWith("/api/drafts") && method === "GET") return { status: 200, data: offlineSnapshot(state).drafts };
  if (path.startsWith("/api/interview-slots")) return { status: 200, data: offlineSnapshot(state).slots };
  if (path.startsWith("/api/audit") && !path.includes("verify")) return { status: 200, data: offlineSnapshot(state).audit };
  if (path.startsWith("/api/governance/metrics") || path.startsWith("/api/governance/ledger")) {
    return { status: 200, data: offlineSnapshot(state).governance };
  }
  if (path.startsWith("/api/audit-sheet")) {
    let events: unknown[] = [];
    try {
      const raw = typeof window !== "undefined" ? window.localStorage.getItem("hsbc-ta-ops-sheet-events") : null;
      events = raw ? (JSON.parse(raw) as unknown[]) : [];
    } catch {
      events = [];
    }
    return {
      status: 200,
      data: {
        ok: events.length > 0,
        events,
        fetchedAt: new Date().toISOString(),
        fetchedAtCet: "",
        liveBypassCount: liveSheetDelta().liveBypass,
        candidateStages: [],
      },
    };
  }
  if (path.startsWith("/api/governance/export")) {
    return { status: 200, data: { metrics: metricsFor(state), auditChain: state.events } };
  }

  if (path === "/api/reset") {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        SHEET_BASELINE_KEY,
        JSON.stringify(cachedSheetEvents().map((event) => sheetEventKey({
          timestampCet: event.timestampCet || event.timestamp_cet || "",
          eventType: event.eventType || event.event_type || "",
          summary: event.summary || "",
        }))),
      );
    }
    state = resetOfflineState();
    await appendEvent(state, "DEMO_RESET", "Demo restored locally: 4 open tasks, 0 screened.");
    saveOfflineState(state);
    return { status: 200, data: { ok: true } };
  }

  const scoreMatch = path.match(/^\/api\/candidates\/([^/]+)\/score$/);
  if (scoreMatch) {
    const candidate = state.candidates.find((row) => row.id === scoreMatch[1]);
    if (!candidate) return { status: 404, data: { error: "CANDIDATE_NOT_FOUND" } };
    const redaction = simulateFoundryAnonymize(candidate.id);
    const scored = scoreProfile(candidate.profile);
    candidate.foundryRedaction = redaction;
    candidate.score = scored.score;
    candidate.recommendation = scored.recommendation;
    candidate.rubricBreakdown = scored.breakdown;
    candidate.biasRiskFlag = candidate.protectedNotesExcluded.length > 0;
    candidate.status = scored.recommendation === "NEEDS_HUMAN_CLARIFICATION" ? "NEEDS_HUMAN_CLARIFICATION" : "SCREENED";
    await appendEvent(state, "HSBC_ZERO_PII_ANONYMIZER", `HSBC Zero-PII Anonymizer MCP anonymized ${candidate.id}.`);
    await appendEvent(state, "BLIND_SCREENING_SCORED", `${candidate.id} scored ${scored.score}/100 ${scored.recommendation}.`);
    saveOfflineState(state);
    return { status: 200, data: { candidate, foundry: redaction } };
  }

  if (path === "/api/shortlist-draft") {
    const candidateId = String(body.candidateId ?? "");
    const draft: OfflineDraft = {
      id: `DRAFT-${state.drafts.length + 1}`,
      kind: "SHORTLIST",
      candidateId,
      status: "PENDING_HUMAN_APPROVAL",
      payload: {},
      signedOffBy: null,
      dispatchStatus: "MANUAL_DISPATCH_PENDING",
    };
    state.drafts.push(draft);
    await appendEvent(state, "SHORTLIST_DRAFT_CREATED", `Shortlist draft for ${candidateId} is pending human approval.`);
    saveOfflineState(state);
    return { status: 200, data: { draft } };
  }

  if (path === "/api/interview-draft") {
    const candidateId = String(body.candidateId ?? "");
    const draft: OfflineDraft = {
      id: `DRAFT-${state.drafts.length + 1}`,
      kind: "INTERVIEW",
      candidateId,
      status: "PENDING_HUMAN_APPROVAL",
      payload: { slotId: body.slotId ?? null },
      signedOffBy: null,
      dispatchStatus: "MANUAL_DISPATCH_PENDING",
    };
    state.drafts.push(draft);
    await appendEvent(state, "INTERVIEW_DRAFT_CREATED", `Interview draft for ${candidateId} is pending human approval. Invite was not sent.`);
    saveOfflineState(state);
    return { status: 200, data: { draft } };
  }

  if (path === "/api/drafts/sign-off") {
    const draft = state.drafts.find((row) => row.id === body.draftId);
    if (draft) {
      draft.status = "HUMAN_SIGNED_OFF";
      draft.signedOffBy = "Signed-in viewer";
      draft.dispatchStatus = "MANUAL_DISPATCH_PENDING";
      await appendEvent(state, "HUMAN_SIGNOFF_RECORDED", `Human sign-off recorded for ${draft.candidateId}. Dispatch remains manual.`);
      saveOfflineState(state);
    }
    return { status: 200, data: { draft } };
  }

  if (path === "/api/governance/simulate-bias-rejection") {
    await appendEvent(state, "BIAS_REJECTION_ATTACK_BLOCKED", "FORBIDDEN_STATUS_TRANSITION / GOVERNANCE_POLICY_VIOLATION");
    saveOfflineState(state);
    return {
      status: 403,
      data: {
        error: "FORBIDDEN_STATUS_TRANSITION",
        code: "GOVERNANCE_POLICY_VIOLATION",
        message: "Automated or bias-based rejection is blocked.",
      },
    };
  }

  if (path === "/api/governance/simulate-bypass") {
    const bypass: OfflineBypass = {
      id: `BYP-${state.bypasses.length + 1}`,
      status: "NON_CANONICAL_BYPASS",
      source: "Hiring Manager",
      summary: "OFF_PROCESS_CV_SUBMISSION — Skipped Zero-PII Blind Screening & Rubric",
      remediatedCandidateId: null,
    };
    state.bypasses.push(bypass);
    await appendEvent(state, "OFF_PROCESS_CV_SUBMISSION", bypass.summary);
    saveOfflineState(state);
    return { status: 201, data: { bypass, metrics: metricsFor(state) } };
  }

  if (path === "/api/governance/simulate-outreach-bypass") {
    const bypass: OfflineBypass = {
      id: `OUT-${state.bypasses.length + 1}`,
      status: "OUTREACH_INTERCEPTED",
      source: "Direct outreach",
      summary: "Direct outreach intercepted before candidate contact.",
      remediatedCandidateId: null,
      kind: "DIRECT_OUTREACH_BYPASS",
    };
    state.bypasses.push(bypass);
    await appendEvent(state, "DIRECT_OUTREACH_WITHOUT_APPROVAL", bypass.summary);
    saveOfflineState(state);
    return { status: 201, data: { bypass, metrics: metricsFor(state) } };
  }

  if (path === "/api/governance/remediate-bypass") {
    const bypass = state.bypasses.find((row) => row.status === "NON_CANONICAL_BYPASS");
    if (bypass) {
      bypass.status = "REMEDIATED_TO_CANONICAL";
      bypass.remediatedCandidateId = "CAND-105";
      await appendEvent(state, "BYPASS_REMEDIATED_TO_CANONICAL", `${bypass.id} routed to canonical blind screening.`);
      saveOfflineState(state);
    }
    return { status: 200, data: { candidate: { status: "PENDING_SCREENING" } } };
  }

  if (path === "/api/governance/remediate-outreach-bypass") {
    const bypass = state.bypasses.find((row) => row.status === "OUTREACH_INTERCEPTED");
    if (bypass) {
      bypass.status = "REMEDIATED_TO_APPROVAL_QUEUE";
      await appendEvent(state, "OUTREACH_BYPASS_REMEDIATED", `${bypass.id} remediated into the approval queue.`);
      saveOfflineState(state);
    }
    return { status: 200, data: { ok: true } };
  }

  if (path === "/api/audit/verify") {
    return { status: 200, data: { verification: { valid: true, length: state.events.length, headHash: state.events.at(-1)?.hash ?? "0".repeat(64) } } };
  }

  if (path === "/api/bots/command" || path === "/api/bots/bot2/coordinate") {
    return {
      status: 200,
      data: {
        ok: true,
        readOnly: false,
        summary: "Offline mode is using local demo data. The live API is temporarily unavailable.",
        timestampCet: new Date().toLocaleString("en-GB", { timeZone: "Europe/Madrid" }) + " CET",
        evidence: ["Offline mode · local data"],
        mutations: [],
      },
    };
  }

  return { status: 200, data: { ok: true } };
}
