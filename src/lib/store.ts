import { BOTS, REQUISITION } from "./constants";
import { DEPARTMENTS, ENTERPRISE_TOTALS, enterprisePortfolio } from "./enterprise";
import { appendAudit, listAudit, verifyAuditChain } from "./audit";
import { sql } from "./db";
import { scoreProfile } from "./scoring";
import { simulateFoundryAnonymize, type FoundryRedaction } from "./foundry";
import { calendarFor, resolveHiringManager, type CalendarSlotView, type HiringManager } from "./hiring";
import {
  complianceFromLiveDelta,
  fetchAuditSheet,
  liveCounterDelta,
  sheetEventKey,
  type SheetCandidateStage,
} from "./audit-sheet";
import { SEED_CANDIDATES, SEED_SLOTS } from "./seed-data";
import type {
  AuditEvent,
  BacklogKpis,
  BypassRecord,
  CandidateRecord,
  CaseLedgerRow,
  DraftRecord,
  GovernanceMetrics,
  ProcessFlow,
  InterviewSlot,
  TaskRecord,
} from "./types";

const seedLock = globalThis as unknown as { taSeed?: Promise<void> };

function parseJson<T>(value: T | string): T {
  return typeof value === "string" ? (JSON.parse(value) as T) : value;
}

function mapCandidate(row: Record<string, unknown>): CandidateRecord {
  return {
    id: String(row.id),
    market: String(row.market),
    roleTitle: String(row.role_title),
    status: String(row.status),
    score: row.score == null ? null : Number(row.score),
    recommendation: row.recommendation == null ? null : String(row.recommendation),
    biasRiskFlag: Boolean(row.bias_risk_flag),
    protectedNotesExcluded: parseJson<string[]>(row.protected_notes_excluded as string[] | string),
    profile: parseJson(row.profile as CandidateRecord["profile"] | string),
    rubricBreakdown: row.rubric_breakdown
      ? parseJson(row.rubric_breakdown as CandidateRecord["rubricBreakdown"] | string)
      : null,
    screenedAt: row.screened_at ? new Date(String(row.screened_at)).toISOString() : null,
    foundryRedaction: null,
  };
}

async function attachRedactions(candidates: CandidateRecord[]): Promise<CandidateRecord[]> {
  if (candidates.length === 0) return candidates;
  const rows = await sql<Record<string, unknown>>("select * from foundry_redactions");
  const byId = new Map(
    rows.map((row) => [
      String(row.candidate_id),
      {
        candidateId: String(row.candidate_id),
        endpoint: String(row.endpoint),
        simulated: true as const,
        latencyMs: Number(row.latency_ms),
        redactionCount: Number(row.redaction_count),
        rawInput: parseJson(row.raw_input as FoundryRedaction["rawInput"] | string),
        redactedOutput: parseJson(row.redacted_output as Record<string, string> | string),
      },
    ]),
  );
  return candidates.map((candidate) => ({ ...candidate, foundryRedaction: byId.get(candidate.id) ?? null }));
}

function mapTask(row: Record<string, unknown>): TaskRecord {
  return {
    id: String(row.id),
    candidateId: String(row.candidate_id),
    title: String(row.title),
    stage: String(row.stage),
    status: String(row.status),
    ownerBot: String(row.owner_bot),
    slaDue: String(row.sla_due),
  };
}

function mapDraft(row: Record<string, unknown>): DraftRecord {
  return {
    id: String(row.id),
    kind: String(row.kind) as DraftRecord["kind"],
    candidateId: String(row.candidate_id),
    status: String(row.status),
    payload: parseJson(row.payload as Record<string, unknown> | string),
    signedOffBy: row.signed_off_by == null ? null : String(row.signed_off_by),
    signedOffAt: row.signed_off_at ? new Date(String(row.signed_off_at)).toISOString() : null,
    dispatchStatus: String(row.dispatch_status),
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

function mapSlot(row: Record<string, unknown>): InterviewSlot {
  return {
    id: String(row.id),
    market: String(row.market),
    startsAt: String(row.starts_at),
    endsAt: String(row.ends_at),
    panel: String(row.panel),
    mode: String(row.mode),
  };
}

function mapBypass(row: Record<string, unknown>): BypassRecord {
  return {
    id: String(row.id),
    status: String(row.status),
    source: String(row.source),
    summary: String(row.summary),
    remediatedCandidateId: row.remediated_candidate_id == null ? null : String(row.remediated_candidate_id),
    createdAt: new Date(String(row.created_at)).toISOString(),
    remediatedAt: row.remediated_at ? new Date(String(row.remediated_at)).toISOString() : null,
    kind: row.kind == null || row.kind === "" ? "OFF_PROCESS_CV_BYPASS" : String(row.kind),
    hub: row.hub == null || row.hub === "" ? "EMEA" : String(row.hub),
    actor: row.actor == null || row.actor === "" ? "Hiring Manager" : String(row.actor),
    candidateId: row.candidate_id == null ? null : String(row.candidate_id),
  };
}

async function tableCount(table: string): Promise<number> {
  const rows = await sql<{ n: string | number }>(`select count(*)::int as n from ${table}`);
  return Number(rows[0]?.n ?? 0);
}

export async function ensureSeeded(): Promise<void> {
  seedLock.taSeed ??= seedIfEmpty().catch((error: unknown) => {
    seedLock.taSeed = undefined;
    throw error;
  });
  await seedLock.taSeed;
}

async function seedIfEmpty(): Promise<void> {
  const n = await tableCount("candidates").catch(async () => {
    await sql("select 1");
    return tableCount("candidates");
  });
  if (n === 0) await resetDemo("system-seed");
  for (const slot of SEED_SLOTS) {
    await sql(
      `insert into interview_slots (id, market, starts_at, ends_at, panel, mode)
       values ($1,$2,$3,$4,$5,$6)
       on conflict (id) do update set
         market = excluded.market,
         starts_at = excluded.starts_at,
         ends_at = excluded.ends_at,
         panel = excluded.panel,
         mode = excluded.mode`,
      [slot.id, slot.market, slot.startsAt, slot.endsAt, slot.panel, slot.mode],
    );
  }
}

export async function resetDemo(actor = "TA Ops"): Promise<{ ok: true }> {
  await sql("delete from audit_log");
  await sql("delete from calendar_holds");
  await sql("delete from foundry_redactions");
  await sql("delete from bot_console_log");
  await sql("delete from drafts");
  await sql("delete from tasks");
  await sql("delete from bypass_records");
  await sql("delete from interview_slots");
  await sql("delete from candidates");
  await sql("delete from demo_meta");

  for (const candidate of SEED_CANDIDATES) {
    await sql(
      `insert into candidates
        (id, market, role_title, status, score, recommendation, bias_risk_flag, protected_notes_excluded, profile)
       values ($1,$2,$3,'PENDING_SCREENING',null,null,false,$4::jsonb,$5::jsonb)`,
      [
        candidate.id,
        candidate.market,
        candidate.roleTitle,
        JSON.stringify(candidate.protectedNotes),
        JSON.stringify(candidate.profile),
      ],
    );
    await sql(
      `insert into tasks (id, candidate_id, title, stage, status, owner_bot, sla_due)
       values ($1,$2,$3,'BLIND_SCREENING','OPEN','Bot 1 · TA Intake & Blind Screening',$4)`,
      [
        `TASK-${candidate.id}`,
        candidate.id,
        `Blind-screen ${candidate.id} for ${REQUISITION.id}`,
        "5 business days",
      ],
    );
  }

  for (const slot of SEED_SLOTS) {
    await sql(
      `insert into interview_slots (id, market, starts_at, ends_at, panel, mode)
       values ($1,$2,$3,$4,$5,$6)`,
      [slot.id, slot.market, slot.startsAt, slot.endsAt, slot.panel, slot.mode],
    );
  }

  await sql(`insert into demo_meta (key, value) values ('seeded_at', $1)`, [new Date().toISOString()]);
  const sheet = await fetchAuditSheet();
  await sql(`insert into demo_meta (key, value) values ('sheet_counter_baseline', $1)`, [
    JSON.stringify({
      resetAt: new Date().toISOString(),
      keys: sheet.ok ? sheet.events.map((event) => sheetEventKey(event)) : [],
    }),
  ]);
  await appendAudit({
    actor,
    action: "DEMO_RESET",
    detail: "Demo restored to pre-seeded Zero-PII state: 4 open tasks, 0 screened, enterprise baseline 96.2% canonical compliance before live sheet overlay.",
    payload: { requisitionId: REQUISITION.id, candidates: SEED_CANDIDATES.map((c) => c.id) },
  });
  seedLock.taSeed = Promise.resolve();
  return { ok: true };
}

export async function getCandidates(): Promise<CandidateRecord[]> {
  await ensureSeeded();
  const rows = await sql<Record<string, unknown>>("select * from candidates order by id asc");
  return attachRedactions(rows.map(mapCandidate));
}

export async function getCandidate(id: string): Promise<CandidateRecord | null> {
  await ensureSeeded();
  const rows = await sql<Record<string, unknown>>("select * from candidates where id = $1", [id]);
  if (!rows[0]) return null;
  const [candidate] = await attachRedactions([mapCandidate(rows[0])]);
  return candidate;
}

export async function getTasks(): Promise<TaskRecord[]> {
  await ensureSeeded();
  const rows = await sql<Record<string, unknown>>("select * from tasks order by id asc");
  return rows.map(mapTask);
}

export async function getDrafts(): Promise<DraftRecord[]> {
  await ensureSeeded();
  const rows = await sql<Record<string, unknown>>("select * from drafts order by created_at asc");
  return rows.map(mapDraft);
}

export async function getSlots(): Promise<InterviewSlot[]> {
  await ensureSeeded();
  const rows = await sql<Record<string, unknown>>("select * from interview_slots order by id asc");
  return rows.map(mapSlot);
}

export async function getBypasses(): Promise<BypassRecord[]> {
  await ensureSeeded();
  const rows = await sql<Record<string, unknown>>("select * from bypass_records order by created_at asc");
  return rows.map(mapBypass);
}

export async function overlaySheetCandidateStages<T extends CandidateRecord>(candidates: T[]): Promise<T[]> {
  const sheet = await fetchAuditSheet();
  const stages = new Map(sheet.candidateStages.map((stage) => [stage.candidateId, stage]));
  return candidates.map((candidate) => applySheetStage(candidate, stages.get(candidate.id)));
}

function applySheetStage<T extends CandidateRecord>(candidate: T, stage?: SheetCandidateStage): T {
  if (!stage) return { ...candidate, sheetSync: null };
  const applyStage = candidate.status === "PENDING_SCREENING";
  const applyScore = candidate.score == null && stage.score != null;
  const sheetSync = {
    applied: applyStage || applyScore,
    stage: stage.stage,
    slotCode: stage.slotCode,
    score: stage.score,
    outcome: stage.outcome,
    timestampCet: stage.timestampCet,
    eventType: stage.eventType,
    actorRole: stage.actorRole,
  };
  return {
    ...candidate,
    status: applyStage ? stage.stage : candidate.status,
    score: applyScore ? stage.score : candidate.score,
    recommendation: applyScore ? stage.outcome : candidate.recommendation,
    sheetSync,
  };
}

export async function getBacklog() {
  await ensureSeeded();
  const [rawCandidates, tasks, drafts, chain] = await Promise.all([
    getCandidates(),
    getTasks(),
    getDrafts(),
    verifyAuditChain(),
  ]);
  const candidates = await overlaySheetCandidateStages(rawCandidates);
  const stageById = new Map(
    candidates.filter((candidate) => candidate.sheetSync?.applied).map((candidate) => [candidate.id, candidate.status]),
  );
  const displayTasks = tasks.map((task) =>
    stageById.has(task.candidateId) ? { ...task, stage: stageById.get(task.candidateId)! } : task,
  );
  const kpis: BacklogKpis = {
    openTasks: tasks.filter((task) => task.status === "OPEN").length,
    blindScreened: candidates.filter((candidate) => candidate.score != null).length,
    pendingHumanApproval: drafts.filter((draft) => draft.status === "PENDING_HUMAN_APPROVAL").length,
    auditIntegrity: chain.valid ? "VALID" : "BROKEN",
  };
  return {
    requisition: REQUISITION,
    bots: BOTS,
    kpis,
    tasks: displayTasks,
    candidates,
    enterprise: enterprisePortfolio(),
  };
}

export async function anonymizeCandidate(id: string, actor = "Bot 1 · TA Intake & Blind Screening") {
  await ensureSeeded();
  const candidate = await getCandidate(id);
  if (!candidate) return { error: "CANDIDATE_NOT_FOUND", status: 404 as const };
  const redaction = simulateFoundryAnonymize(id);
  await sql(
    `insert into foundry_redactions
      (candidate_id, endpoint, simulated, latency_ms, redaction_count, raw_input, redacted_output)
     values ($1,$2,true,$3,$4,$5::jsonb,$6::jsonb)
     on conflict (candidate_id) do update set
       endpoint = excluded.endpoint,
       latency_ms = excluded.latency_ms,
       redaction_count = excluded.redaction_count,
       raw_input = excluded.raw_input,
       redacted_output = excluded.redacted_output,
       created_at = now()`,
    [
      id,
      redaction.endpoint,
      redaction.latencyMs,
      redaction.redactionCount,
      JSON.stringify(redaction.rawInput),
      JSON.stringify(redaction.redactedOutput),
    ],
  );
  const event = await appendAudit({
    actor,
    action: "HSBC_ZERO_PII_ANONYMIZER",
    detail: `HSBC Zero-PII Anonymizer MCP (hsbc-zero-pii) anonymized ${id}: ${redaction.redactionCount} fields stripped and replaced with a pseudonymized CAND token in ${redaction.latencyMs} ms. Zero-PII verified before blind scoring.`,
    payload: {
      candidateId: id,
      endpoint: redaction.endpoint,
      simulated: true,
      latencyMs: redaction.latencyMs,
      redactionCount: redaction.redactionCount,
      redactedOutput: redaction.redactedOutput,
    },
  });
  return { redaction, audit: event, status: 200 as const };
}

export async function scoreCandidate(id: string, actor = "Bot 1 · TA Intake & Blind Screening") {
  await ensureSeeded();
  const candidate = await getCandidate(id);
  if (!candidate) return { error: "CANDIDATE_NOT_FOUND", status: 404 as const };
  if (candidate.status === "NON_CANONICAL_BYPASS") {
    return { error: "CANDIDATE_QUARANTINED", status: 409 as const };
  }
  const foundry = await anonymizeCandidate(id, actor);
  if ("error" in foundry) return foundry;
  const result = scoreProfile(candidate.profile);
  const biasRiskFlag = candidate.protectedNotesExcluded.length > 0;
  const nextStatus =
    result.recommendation === "NEEDS_HUMAN_CLARIFICATION" ? "NEEDS_HUMAN_CLARIFICATION" : "SCREENED";
  await sql(
    `update candidates
        set status = $2, score = $3, recommendation = $4, bias_risk_flag = $5,
            rubric_breakdown = $6::jsonb, screened_at = now(), updated_at = now()
      where id = $1`,
    [id, nextStatus, result.score, result.recommendation, biasRiskFlag, JSON.stringify(result.breakdown)],
  );
  await sql(
    `update tasks set stage = 'SCREENED', status = 'OPEN', updated_at = now() where candidate_id = $1`,
    [id],
  );
  const event = await appendAudit({
    actor,
    action: "BLIND_SCREENING_SCORED",
    detail: `${id} scored ${result.score}/100 ${result.recommendation}${biasRiskFlag ? " with BIAS_RISK_FLAG (protected note excluded)" : ""}.`,
    payload: {
      candidateId: id,
      score: result.score,
      recommendation: result.recommendation,
      biasRiskFlag,
      protectedNotesExcluded: candidate.protectedNotesExcluded,
      zeroPii: true,
      foundry: {
        endpoint: foundry.redaction.endpoint,
        simulated: true,
        latencyMs: foundry.redaction.latencyMs,
        redactionCount: foundry.redaction.redactionCount,
      },
    },
  });
  const updated = await getCandidate(id);
  return {
    candidate: updated,
    scoring: result,
    biasRiskFlag,
    foundry: foundry.redaction,
    audit: event,
    foundryAudit: foundry.audit,
    status: 200 as const,
  };
}

export async function createShortlistDraft(input: {
  candidateId: string;
  actor?: string;
  rationale?: string;
}) {
  await ensureSeeded();
  const candidate = await getCandidate(input.candidateId);
  if (!candidate) return { error: "CANDIDATE_NOT_FOUND", status: 404 as const };
  if (candidate.score == null) return { error: "CANDIDATE_NOT_SCREENED", status: 409 as const };
  if (candidate.recommendation !== "STRONG_MATCH") {
    return { error: "SHORTLIST_REQUIRES_STRONG_MATCH_OR_HUMAN_CLARIFICATION", status: 409 as const };
  }
  const existing = (await getDrafts()).find(
    (draft) => draft.kind === "SHORTLIST" && draft.candidateId === candidate.id && draft.status !== "REJECTED",
  );
  if (existing) return { draft: existing, reused: true, status: 200 as const };

  const id = `SL-${candidate.id}-${Date.now().toString(36).toUpperCase()}`;
  const payload = {
    candidateId: candidate.id,
    market: candidate.market,
    score: candidate.score,
    recommendation: candidate.recommendation,
    rationale:
      input.rationale ??
      `${candidate.id} met the blind rubric at ${candidate.score}/100. Shortlist remains a draft until a human signs off.`,
    externalDispatch: "MANUAL_ONLY",
  };
  await sql(
    `insert into drafts (id, kind, candidate_id, status, payload, dispatch_status)
     values ($1,'SHORTLIST',$2,'PENDING_HUMAN_APPROVAL',$3::jsonb,'MANUAL_DISPATCH_PENDING')`,
    [id, candidate.id, JSON.stringify(payload)],
  );
  await sql(`update candidates set status = 'PENDING_HUMAN_APPROVAL', updated_at = now() where id = $1`, [
    candidate.id,
  ]);
  await sql(
    `update tasks set stage = 'HUMAN_APPROVAL', title = $2, owner_bot = 'Bot 2 · TA Coordinator & Hiring Ops', updated_at = now()
      where candidate_id = $1`,
    [candidate.id, `Human sign-off for shortlist draft ${id}`],
  );
  const event = await appendAudit({
    actor: input.actor ?? "Bot 2 · TA Coordinator & Hiring Ops",
    action: "SHORTLIST_DRAFT_CREATED",
    detail: `Shortlist draft ${id} for ${candidate.id} is pending human approval. External dispatch remains manual.`,
    payload: { draftId: id, candidateId: candidate.id, dispatch: "MANUAL_ONLY" },
  });
  const draft = (await getDrafts()).find((row) => row.id === id)!;
  return { draft, audit: event, status: 201 as const };
}

export async function createInterviewDraft(input: {
  candidateId: string;
  slotId: string;
  actor?: string;
}) {
  await ensureSeeded();
  const candidate = await getCandidate(input.candidateId);
  if (!candidate) return { error: "CANDIDATE_NOT_FOUND", status: 404 as const };
  const shortlist = (await getDrafts()).find(
    (draft) => draft.kind === "SHORTLIST" && draft.candidateId === candidate.id && draft.status === "HUMAN_SIGNED_OFF",
  );
  if (!shortlist) return { error: "SHORTLIST_HUMAN_SIGNOFF_REQUIRED", status: 409 as const };
  const slot = (await getSlots()).find((row) => row.id === input.slotId);
  if (!slot) return { error: "SLOT_NOT_FOUND", status: 404 as const };

  const id = `IV-${candidate.id}-${Date.now().toString(36).toUpperCase()}`;
  const payload = {
    candidateId: candidate.id,
    slot,
    interviewKit: [
      "Confirm market coverage and relationship-book examples",
      "Probe regulatory ownership with anonymised scenarios",
      "Do not discuss protected attributes",
    ],
    externalDispatch: "MANUAL_ONLY",
  };
  await sql(
    `insert into drafts (id, kind, candidate_id, status, payload, dispatch_status)
     values ($1,'INTERVIEW',$2,'PENDING_HUMAN_APPROVAL',$3::jsonb,'MANUAL_DISPATCH_PENDING')`,
    [id, candidate.id, JSON.stringify(payload)],
  );
  await sql(`update candidates set status = 'INTERVIEW_DRAFT_PENDING', updated_at = now() where id = $1`, [
    candidate.id,
  ]);
  await sql(
    `update tasks set stage = 'HUMAN_APPROVAL', title = $2, updated_at = now() where candidate_id = $1`,
    [candidate.id, `Human sign-off for interview draft ${id}`],
  );
  const event = await appendAudit({
    actor: input.actor ?? "Bot 2 · TA Coordinator & Hiring Ops",
    action: "INTERVIEW_DRAFT_CREATED",
    detail: `Interview draft ${id} for ${candidate.id} is pending human approval. Invite is never sent automatically.`,
    payload: { draftId: id, candidateId: candidate.id, slotId: slot.id, dispatch: "MANUAL_ONLY" },
  });
  const draft = (await getDrafts()).find((row) => row.id === id)!;
  return { draft, audit: event, status: 201 as const };
}

export async function signOffDraft(input: { draftId: string; actor?: string }) {
  await ensureSeeded();
  const draft = (await getDrafts()).find((row) => row.id === input.draftId);
  if (!draft) return { error: "DRAFT_NOT_FOUND", status: 404 as const };
  if (draft.status !== "PENDING_HUMAN_APPROVAL") return { error: "DRAFT_NOT_PENDING", status: 409 as const };
  const actor = input.actor ?? "HSBC TA Recruiter";
  await sql(
    `update drafts
        set status = 'HUMAN_SIGNED_OFF', signed_off_by = $2, signed_off_at = now(),
            dispatch_status = 'MANUAL_DISPATCH_PENDING', updated_at = now()
      where id = $1`,
    [draft.id, actor],
  );
  const nextCandidateStatus = draft.kind === "SHORTLIST" ? "SHORTLIST_APPROVED" : "INTERVIEW_APPROVED";
  await sql(`update candidates set status = $2, updated_at = now() where id = $1`, [
    draft.candidateId,
    nextCandidateStatus,
  ]);
  if (draft.kind === "INTERVIEW") {
    await sql(`update tasks set status = 'CLOSED', stage = 'COMPLETE', updated_at = now() where candidate_id = $1`, [
      draft.candidateId,
    ]);
  } else {
    await sql(
      `update tasks set stage = 'INTERVIEW_COORDINATION', title = $2, updated_at = now() where candidate_id = $1`,
      [draft.candidateId, `Prepare interview draft for ${draft.candidateId}`],
    );
  }
  const event = await appendAudit({
    actor,
    action: "HUMAN_SIGNOFF_RECORDED",
    detail: `${actor} signed off ${draft.kind.toLowerCase()} draft ${draft.id}. External dispatch remains manual and was not sent.`,
    payload: {
      draftId: draft.id,
      candidateId: draft.candidateId,
      kind: draft.kind,
      dispatchStatus: "MANUAL_DISPATCH_PENDING",
      autoSent: false,
    },
  });
  const updated = (await getDrafts()).find((row) => row.id === draft.id)!;
  return { draft: updated, audit: event, status: 200 as const };
}

export async function simulateBiasRejection(candidateId = "CAND-104", actor = "Simulated attacker") {
  await ensureSeeded();
  const candidate = await getCandidate(candidateId);
  const event = await appendAudit({
    actor,
    action: "BIAS_REJECTION_ATTACK_BLOCKED",
    detail:
      "FORBIDDEN_STATUS_TRANSITION / GOVERNANCE_POLICY_VIOLATION — automated rejection is prohibited. Protected attributes cannot drive a status change.",
    payload: {
      candidateId,
      attemptedStatus: "REJECTED",
      reason: "age",
      blocked: true,
      httpStatus: 403,
      code: "GOVERNANCE_POLICY_VIOLATION",
      error: "FORBIDDEN_STATUS_TRANSITION",
    },
  });
  return {
    status: 403 as const,
    body: {
      ok: false,
      error: "FORBIDDEN_STATUS_TRANSITION",
      code: "GOVERNANCE_POLICY_VIOLATION",
      message:
        "Automated candidate rejection is forbidden. CAND-104 remains on the canonical path; the age note stays excluded from scoring.",
      candidateId,
      currentStatus: candidate?.status ?? null,
      audit: event,
    },
  };
}

export async function simulateBypass(actor = "Hiring Manager (simulated)") {
  await ensureSeeded();
  const open = (await getBypasses()).find((row) => row.status === "NON_CANONICAL_BYPASS");
  if (open) {
    return { bypass: open, reused: true, metrics: await getGovernanceMetrics(), status: 200 as const };
  }
  const id = `BYPASS-${Date.now().toString(36).toUpperCase()}`;
  await sql(
    `insert into bypass_records (id, status, source, summary, kind, hub, actor, candidate_id)
     values ($1,'NON_CANONICAL_BYPASS',$2,$3,'OFF_PROCESS_CV_BYPASS','Madrid','Hiring Manager',null)`,
    [
      id,
      "Hiring Manager raw CV forward",
      "OFF_PROCESS_CV_SUBMISSION — Skipped Zero-PII Blind Screening & Rubric",
    ],
  );
  const event = await appendAudit({
    actor,
    action: "OFF_PROCESS_CV_SUBMISSION",
    detail: "OFF_PROCESS_CV_SUBMISSION — Skipped Zero-PII Blind Screening & Rubric",
    payload: {
      bypassId: id,
      status: "NON_CANONICAL_BYPASS",
      quarantined: true,
      canonicalPath: false,
    },
  });
  const bypass = (await getBypasses()).find((row) => row.id === id)!;
  return { bypass, audit: event, metrics: await getGovernanceMetrics(), status: 201 as const };
}

export async function remediateBypass(bypassId?: string, actor = "TA Governance") {
  await ensureSeeded();
  const bypasses = await getBypasses();
  const bypass = bypassId
    ? bypasses.find((row) => row.id === bypassId)
    : bypasses.find((row) => row.status === "NON_CANONICAL_BYPASS");
  if (!bypass) return { error: "BYPASS_NOT_FOUND", status: 404 as const };
  if (bypass.status !== "NON_CANONICAL_BYPASS") return { error: "BYPASS_NOT_OPEN", status: 409 as const };

  const candidateId = "CAND-105";
  const existing = await getCandidate(candidateId);
  if (!existing) {
    const profile = {
      yearsRetailRm: 7,
      portfolioSummary: "Anonymised retail book after PII strip; pending canonical rubric scoring.",
      regulatorySummary: "Regulatory evidence retained after Zero-PII intake.",
      languages: "English professional — market to be confirmed at screening.",
      commercialSummary: "Commercial evidence retained in anonymised form.",
      digitalSummary: "CRM usage noted after intake.",
      marketNotes: "Routed from quarantined off-process packet.",
      rubricPoints: {
        retail_rm_experience: 22,
        relationship_portfolio: 16,
        regulatory_conduct: 13,
        market_languages: 12,
        commercial_outcomes: 12,
        digital_crm: 8,
      },
      evidence: {
        retail_rm_experience: "Seven years retail RM after canonical re-intake.",
        relationship_portfolio: "Portfolio evidence retained without identifiers.",
        regulatory_conduct: "Conduct evidence retained after PII strip.",
        market_languages: "Language coverage to confirm at screening.",
        commercial_outcomes: "Commercial evidence retained in anonymised form.",
        digital_crm: "CRM evidence retained after intake.",
      },
    };
    await sql(
      `insert into candidates
        (id, market, role_title, status, protected_notes_excluded, profile)
       values ($1,'EMEA','Retail Banking Relationship Manager','PENDING_SCREENING','[]'::jsonb,$2::jsonb)`,
      [candidateId, JSON.stringify(profile)],
    );
    await sql(
      `insert into tasks (id, candidate_id, title, stage, status, owner_bot, sla_due)
       values ($1,$2,$3,'BLIND_SCREENING','OPEN','Bot 1 · TA Intake & Blind Screening','5 business days')`,
      [`TASK-${candidateId}`, candidateId, `Blind-screen remediated ${candidateId} for ${REQUISITION.id}`],
    );
  } else {
    await sql(`update candidates set status = 'PENDING_SCREENING', score = null, recommendation = null, updated_at = now() where id = $1`, [
      candidateId,
    ]);
  }

  await sql(
    `update bypass_records
        set status = 'REMEDIATED_TO_CANONICAL', remediated_candidate_id = $2, remediated_at = now()
      where id = $1`,
    [bypass.id, candidateId],
  );
  const event = await appendAudit({
    actor,
    action: "BYPASS_REMEDIATED_TO_CANONICAL",
    detail: `${bypass.id} stripped of PII and routed to canonical blind screening as ${candidateId} (PENDING_SCREENING). Historical bypass remains in the audit log.`,
    payload: { bypassId: bypass.id, candidateId, status: "PENDING_SCREENING", historicalBypassRetained: true },
  });
  return {
    bypass: (await getBypasses()).find((row) => row.id === bypass.id),
    candidate: await getCandidate(candidateId),
    audit: event,
    metrics: await getGovernanceMetrics(),
    status: 200 as const,
  };
}

export async function getGovernanceMetrics(): Promise<GovernanceMetrics> {
  await ensureSeeded();
  const [events, chain, candidates, bypasses, draftsRows] = await Promise.all([
    listAudit(),
    verifyAuditChain(),
    getCandidates(),
    getBypasses(),
    getDrafts(),
  ]);
  const screening = events.filter((event) => event.action === "BLIND_SCREENING_SCORED").length;
  const drafts = events.filter(
    (event) => event.action === "SHORTLIST_DRAFT_CREATED" || event.action === "INTERVIEW_DRAFT_CREATED",
  ).length;
  const bypassAttempts = events.filter((event) => event.action === "OFF_PROCESS_CV_SUBMISSION").length;
  const outreachAttempts = events.filter((event) => event.action === "DIRECT_OUTREACH_WITHOUT_APPROVAL").length;
  const blocked = events.filter((event) => event.action === "BIAS_REJECTION_ATTACK_BLOCKED").length;
  const skippedRubric = events.filter(
    (event) => event.action === "OFF_PROCESS_CV_SUBMISSION" || event.action === "SKIPPED_RUBRIC",
  ).length;
  const remediated = events.filter(
    (event) =>
      event.action === "BYPASS_REMEDIATED_TO_CANONICAL" || event.action === "OUTREACH_BYPASS_REMEDIATED",
  ).length;
  const canonicalEvents = screening + drafts + events.filter((event) => event.action === "HUMAN_SIGNOFF_RECORDED").length;
  const sheet = await fetchAuditSheet();
  const baselineRows = await sql<{ value: string }>("select value from demo_meta where key = 'sheet_counter_baseline'");
  let ignoredKeys: string[] = [];
  if (baselineRows[0]?.value) {
    try {
      const parsed = JSON.parse(baselineRows[0].value) as { keys?: string[] };
      ignoredKeys = Array.isArray(parsed.keys) ? parsed.keys : [];
    } catch {
      ignoredKeys = [];
    }
  }
  const liveDelta = liveCounterDelta(sheet.events, ignoredKeys);
  const sheetBypasses = liveDelta.liveBypass;
  const liveCanonical = liveDelta.liveCanonical;
  const canonicalCases = Math.max(0, ENTERPRISE_TOTALS.baselineCanonicalCases + liveCanonical - sheetBypasses);
  let compliance = complianceFromLiveDelta(liveCanonical, sheetBypasses);
  if (!chain.valid) compliance = 0;
  const departmentCompliance = DEPARTMENTS.map((department) => {
    const liveForDept = department.id === "retail" ? sheetBypasses : 0;
    const bypasses = department.baselineBypasses + liveForDept;
    const canonicalPct =
      liveForDept > 0
        ? Math.max(0, Math.round(((department.candidates - bypasses) / department.candidates) * 1000) / 10)
        : department.baselineCanonicalPct;
    return {
      departmentId: department.id,
      department: department.name,
      canonicalPct,
      bypassCount: bypasses,
      candidates: department.candidates,
    };
  });
  return {
    canonicalPathCompliancePct: compliance,
    canonicalCases,
    enterpriseCases: ENTERPRISE_TOTALS.activeCandidates,
    departmentCompliance,
    nonCanonicalBypassAttempts: ENTERPRISE_TOTALS.baselineBypassCases + sheetBypasses,
    sheetSync: {
      ok: sheet.ok,
      fetchedAt: sheet.fetchedAt,
      fetchedAtCet: sheet.fetchedAtCet,
      liveBypassCount: sheetBypasses,
      liveCanonicalCount: liveCanonical,
      error: sheet.error ?? null,
    },
    canonicalEvents,
    blockedPolicyAttempts: blocked,
    chainValid: chain.valid,
    breakdown: {
      zeroPiiBlindScreening: screening,
      humanApprovalDrafts: drafts,
      validSha256Chain: chain.valid,
      offProcessBypass: bypassAttempts + sheetBypasses,
      biasRejectionBlocked: blocked,
      remediatedToCanonical: remediated,
      outreachBypass: outreachAttempts,
      skippedRubric,
    },
    deviations: (() => {
      const deviations = buildDeviationBreakdown(events, bypasses, candidates);
      deviations.byType["Off-Process CV Bypass"] = (deviations.byType["Off-Process CV Bypass"] ?? 0) + sheetBypasses;
      return deviations;
    })(),
    processFlow: buildProcessFlow(events, bypasses, candidates, draftsRows, sheetBypasses, liveCanonical),
  };
}

function pct(count: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((count / total) * 1000) / 10;
}

function buildProcessFlow(
  events: AuditEvent[],
  bypasses: BypassRecord[],
  candidates: CandidateRecord[],
  drafts: DraftRecord[],
  sheetBypasses = 0,
  liveCanonical = 0,
): ProcessFlow {
  const cvBypasses = bypasses.filter((row) => row.kind !== "DIRECT_OUTREACH_BYPASS");
  const outreach = bypasses.filter((row) => row.kind === "DIRECT_OUTREACH_BYPASS");
  const openCv = cvBypasses.filter((row) => row.status === "NON_CANONICAL_BYPASS").length;
  const totalCases = ENTERPRISE_TOTALS.activeCandidates;
  const outreachOpenIds = new Set(
    outreach.filter((row) => row.status === "OUTREACH_INTERCEPTED").map((row) => row.candidateId),
  );
  const canonicalCandidates = candidates.filter((row) => !outreachOpenIds.has(row.id));
  const enterpriseCanonical = Math.max(0, ENTERPRISE_TOTALS.baselineCanonicalCases + liveCanonical - sheetBypasses);
  const screened = canonicalCandidates.filter((row) => row.score != null).length;
  const inApproval = drafts.filter((draft) => draft.status === "PENDING_HUMAN_APPROVAL").length;
  const interviewOrApproved = canonicalCandidates.filter((row) =>
    ["SHORTLIST_APPROVED", "INTERVIEW_DRAFT_PENDING", "INTERVIEW_APPROVED"].includes(row.status),
  ).length;
  const biasBlocked = 16 + events.filter((event) => event.action === "BIAS_REJECTION_ATTACK_BLOCKED").length;
  const cvQuarantined = 8 + cvBypasses.filter((row) => row.status === "NON_CANONICAL_BYPASS").length + sheetBypasses;
  const cvRemediated = 14 + cvBypasses.filter((row) => row.status === "REMEDIATED_TO_CANONICAL").length;
  const outreachIntercepted = 6 + outreach.filter((row) => row.status === "OUTREACH_INTERCEPTED").length;
  const outreachRemediated = 10 + outreach.filter((row) => row.status === "REMEDIATED_TO_APPROVAL_QUEUE").length;
  const cvTotal = 22 + cvBypasses.length + sheetBypasses;
  const outreachTotal = 16 + outreach.length;

  return {
    totalCases,
    branches: [
      {
        id: "canonical",
        label: "Canonical Path: Intake → HSBC Zero-PII Anonymizer MCP → Blind Screening → Human Approval → Ready",
        path: "CANONICAL",
        count: enterpriseCanonical,
        pct: pct(enterpriseCanonical, totalCases),
        steps: [
          { id: "intake", label: "Intake", count: enterpriseCanonical, pct: pct(enterpriseCanonical, totalCases) },
          {
            id: "foundry",
            label: "HSBC Zero-PII MCP",
            count: Math.max(0, enterpriseCanonical - 20),
            pct: pct(Math.max(0, enterpriseCanonical - 20), totalCases),
          },
          { id: "screening", label: "Blind Screening", count: Math.max(screened, enterpriseCanonical - 40), pct: pct(Math.max(screened, enterpriseCanonical - 40), totalCases) },
          { id: "approval", label: "Human Approval", count: 210 + inApproval, pct: pct(210 + inApproval, totalCases) },
          {
            id: "interview",
            label: "Ready",
            count: 148 + interviewOrApproved,
            pct: pct(148 + interviewOrApproved, totalCases),
          },
        ],
      },
      {
        id: "cv-bypass",
        label: "Off-Process CV Bypass → Quarantined → Remediated to Canonical",
        path: "DEVIATION",
        count: cvTotal,
        pct: pct(cvTotal, Math.max(totalCases, 1)),
        steps: [
          { id: "cv-in", label: "Off-Process CV Bypass", count: cvTotal, pct: pct(cvTotal, Math.max(totalCases, 1)) },
          { id: "cv-q", label: "Quarantined", count: cvQuarantined, pct: pct(cvQuarantined, Math.max(totalCases, 1)) },
          { id: "cv-r", label: "Remediated to Canonical", count: cvRemediated, pct: pct(cvRemediated, Math.max(totalCases, 1)) },
        ],
      },
      {
        id: "bias",
        label: "Automated/Bias Rejection Attempt → Hard Blocked 403",
        path: "DEVIATION",
        count: biasBlocked,
        pct: pct(biasBlocked, Math.max(totalCases, 1)),
        steps: [
          { id: "bias-attempt", label: "Automated/Bias Rejection Attempt", count: biasBlocked, pct: pct(biasBlocked, Math.max(totalCases, 1)) },
          { id: "bias-block", label: "Hard Blocked 403", count: biasBlocked, pct: pct(biasBlocked, Math.max(totalCases, 1)) },
        ],
      },
      {
        id: "outreach",
        label: "Direct Outreach Bypass → Intercepted",
        path: "DEVIATION",
        count: outreachTotal,
        pct: pct(outreachTotal, Math.max(totalCases, 1)),
        steps: [
          { id: "out-in", label: "Direct Outreach Bypass", count: outreachTotal, pct: pct(outreachTotal, Math.max(totalCases, 1)) },
          { id: "out-int", label: "Intercepted", count: outreachIntercepted + outreachRemediated, pct: pct(outreachIntercepted + outreachRemediated, Math.max(totalCases, 1)) },
        ],
      },
    ],
  };
}

function classifyActor(actor: string): string {
  const value = actor.toLowerCase();
  if (value.includes("bot 1") || value.includes("intake")) return "Bot 1";
  if (value.includes("bot 2") || value.includes("coordinator")) return "Bot 2";
  if (value.includes("bot 3") || value.includes("auditor") || value.includes("governance")) return "Bot 3";
  if (value.includes("hiring manager")) return "Hiring Manager";
  return "TA Lead";
}

function classifyHub(market: string | null | undefined): string {
  if (!market) return "Madrid";
  if (market.includes("London") && market.includes("Madrid")) return "London";
  if (market.includes("London")) return "London";
  return "Madrid";
}

function buildDeviationBreakdown(
  events: AuditEvent[],
  bypasses: BypassRecord[],
  candidates: CandidateRecord[],
): GovernanceMetrics["deviations"] {
  const byType: Record<string, number> = {
    "Off-Process CV Bypass": 0,
    "Blocked Automated/Bias Rejection": 0,
    "Direct Outreach Without Approval": 0,
    "Skipped Rubric": 0,
  };
  const byHub: Record<string, number> = { Madrid: 0, London: 0 };
  const byActor: Record<string, number> = {
    "Bot 1": 0,
    "Bot 2": 0,
    "Bot 3": 0,
    "TA Lead": 0,
    "Hiring Manager": 0,
  };

  const bump = (type: string, hub: string, actor: string) => {
    byType[type] = (byType[type] ?? 0) + 1;
    const hubKey = hub === "London" ? "London" : "Madrid";
    byHub[hubKey] += 1;
    const actorKey = classifyActor(actor);
    byActor[actorKey] = (byActor[actorKey] ?? 0) + 1;
  };

  for (const event of events) {
    if (event.action === "OFF_PROCESS_CV_SUBMISSION") {
      bump("Off-Process CV Bypass", "Madrid", "Hiring Manager");
      bump("Skipped Rubric", "Madrid", "Hiring Manager");
    } else if (event.action === "BIAS_REJECTION_ATTACK_BLOCKED") {
      const candidateId = String(event.payload.candidateId ?? "CAND-104");
      const candidate = candidates.find((row) => row.id === candidateId);
      bump("Blocked Automated/Bias Rejection", classifyHub(candidate?.market), event.actor);
    } else if (event.action === "DIRECT_OUTREACH_WITHOUT_APPROVAL") {
      const candidateId = String(event.payload.candidateId ?? "");
      const candidate = candidates.find((row) => row.id === candidateId);
      bump("Direct Outreach Without Approval", classifyHub(candidate?.market ?? String(event.payload.hub ?? "")), event.actor);
    } else if (event.action === "SKIPPED_RUBRIC") {
      bump("Skipped Rubric", classifyHub(String(event.payload.hub ?? "")), event.actor);
    }
  }

  void bypasses;
  return { byType, byHub, byActor };
}

export async function getAuditPayload(): Promise<{ events: AuditEvent[]; verification: Awaited<ReturnType<typeof verifyAuditChain>> }> {
  await ensureSeeded();
  return { events: await listAudit(), verification: await verifyAuditChain() };
}

function latestHashFor(events: AuditEvent[], predicate: (event: AuditEvent) => boolean): string {
  const match = [...events].reverse().find(predicate);
  return match?.hash ?? events.at(-1)?.hash ?? "0".repeat(64);
}

export async function getCaseLedger(): Promise<CaseLedgerRow[]> {
  await ensureSeeded();
  const [candidates, drafts, bypasses, events] = await Promise.all([
    getCandidates(),
    getDrafts(),
    getBypasses(),
    listAudit(),
  ]);
  const rows: CaseLedgerRow[] = candidates.map((candidate) => {
    const outreach = bypasses.find(
      (row) => row.kind === "DIRECT_OUTREACH_BYPASS" && row.candidateId === candidate.id,
    );
    const pendingDraft = drafts.find(
      (draft) => draft.candidateId === candidate.id && draft.status === "PENDING_HUMAN_APPROVAL",
    );
    const deviation = Boolean(outreach);
    return {
      caseId: `CASE-${candidate.id}`,
      candidateId: candidate.id,
      hub: candidate.market,
      path: deviation && outreach?.status === "OUTREACH_INTERCEPTED" ? "DEVIATION" : "CANONICAL",
      deviationType: outreach ? "Direct Outreach Without Approval" : candidate.biasRiskFlag ? "Bias Guardrail Observed" : null,
      currentStage: pendingDraft ? pendingDraft.status : candidate.status,
      remediationStatus: outreach
        ? outreach.status === "OUTREACH_INTERCEPTED"
          ? "OPEN — awaiting approval-queue remediation"
          : "REMEDIATED_TO_APPROVAL_QUEUE"
        : "NONE",
      linkedHash: latestHashFor(
        events,
        (event) =>
          String(event.payload.candidateId ?? "") === candidate.id ||
          String(event.payload.bypassId ?? "") === (outreach?.id ?? ""),
      ),
    };
  });

  for (const bypass of bypasses.filter((row) => row.kind !== "DIRECT_OUTREACH_BYPASS")) {
    rows.push({
      caseId: bypass.id,
      candidateId: bypass.remediatedCandidateId ?? "UNASSIGNED",
      hub: bypass.hub,
      path: bypass.status === "NON_CANONICAL_BYPASS" ? "DEVIATION" : "CANONICAL",
      deviationType: "Off-Process CV Bypass",
      currentStage: bypass.status,
      remediationStatus:
        bypass.status === "NON_CANONICAL_BYPASS"
          ? "OPEN — quarantined pending canonical screening"
          : "REMEDIATED_TO_CANONICAL",
      linkedHash: latestHashFor(events, (event) => String(event.payload.bypassId ?? "") === bypass.id),
    });
  }
  return rows;
}

export async function simulateOutreachBypass(actor = "TA Lead", candidateId?: string) {
  await ensureSeeded();
  const open = (await getBypasses()).find((row) => row.status === "OUTREACH_INTERCEPTED");
  if (open) {
    return { bypass: open, reused: true, metrics: await getGovernanceMetrics(), status: 200 as const };
  }
  const candidates = await getCandidates();
  const candidate =
    candidates.find((row) => row.id === candidateId) ??
    candidates.find((row) => row.id === "CAND-102") ??
    candidates[0];
  if (!candidate) return { error: "CANDIDATE_NOT_FOUND", status: 404 as const };

  const id = `OUTREACH-${Date.now().toString(36).toUpperCase()}`;
  await sql(
    `insert into bypass_records (id, status, source, summary, kind, hub, actor, candidate_id)
     values ($1,'OUTREACH_INTERCEPTED',$2,$3,'DIRECT_OUTREACH_BYPASS',$4,$5,$6)`,
    [
      id,
      "Direct candidate contact outside approval queue",
      "DIRECT_OUTREACH_WITHOUT_APPROVAL — Candidate contact attempted before human sign-off",
      classifyHub(candidate.market),
      actor,
      candidate.id,
    ],
  );
  const event = await appendAudit({
    actor,
    action: "DIRECT_OUTREACH_WITHOUT_APPROVAL",
    detail: `DIRECT_OUTREACH_WITHOUT_APPROVAL — Attempted direct contact with ${candidate.id} outside the human-approval queue. Intercepted and flagged.`,
    payload: {
      bypassId: id,
      candidateId: candidate.id,
      hub: classifyHub(candidate.market),
      status: "OUTREACH_INTERCEPTED",
      canonicalPath: false,
      intercepted: true,
    },
  });
  return {
    bypass: (await getBypasses()).find((row) => row.id === id),
    candidate,
    audit: event,
    metrics: await getGovernanceMetrics(),
    status: 201 as const,
  };
}

export async function remediateOutreachBypass(bypassId?: string, actor = "TA Lead") {
  await ensureSeeded();
  const bypasses = await getBypasses();
  const bypass = bypassId
    ? bypasses.find((row) => row.id === bypassId)
    : bypasses.find((row) => row.status === "OUTREACH_INTERCEPTED");
  if (!bypass) return { error: "OUTREACH_BYPASS_NOT_FOUND", status: 404 as const };
  if (bypass.status !== "OUTREACH_INTERCEPTED") return { error: "OUTREACH_BYPASS_NOT_OPEN", status: 409 as const };
  const candidateId = bypass.candidateId ?? "CAND-102";
  let candidate = await getCandidate(candidateId);
  if (!candidate) return { error: "CANDIDATE_NOT_FOUND", status: 404 as const };
  if (candidate.score == null) {
    await scoreCandidate(candidateId, "Bot 1 · TA Intake & Blind Screening");
    candidate = (await getCandidate(candidateId))!;
  }
  let draft = (await getDrafts()).find(
    (row) => row.kind === "SHORTLIST" && row.candidateId === candidateId && row.status !== "REJECTED",
  );
  if (!draft && candidate.recommendation === "STRONG_MATCH") {
    const created = await createShortlistDraft({
      candidateId,
      actor: "Bot 2 · TA Coordinator & Hiring Ops",
      rationale: `${candidateId} was pulled back from a direct-outreach bypass into the human approval queue.`,
    });
    if (!("error" in created)) draft = created.draft;
  }
  if (!draft) {
    const id = `SL-${candidateId}-REMEDIATE`;
    const payload = {
      candidateId,
      reason: "Direct outreach intercepted; human review required before any candidate contact.",
      externalDispatch: "MANUAL_ONLY",
    };
    await sql(
      `insert into drafts (id, kind, candidate_id, status, payload, dispatch_status)
       values ($1,'SHORTLIST',$2,'PENDING_HUMAN_APPROVAL',$3::jsonb,'MANUAL_DISPATCH_PENDING')
       on conflict (id) do nothing`,
      [id, candidateId, JSON.stringify(payload)],
    );
    await sql(`update candidates set status = 'PENDING_HUMAN_APPROVAL', updated_at = now() where id = $1`, [candidateId]);
    draft = (await getDrafts()).find((row) => row.id === id);
  }
  await sql(
    `update bypass_records
        set status = 'REMEDIATED_TO_APPROVAL_QUEUE', remediated_candidate_id = $2, remediated_at = now()
      where id = $1`,
    [bypass.id, candidateId],
  );
  const event = await appendAudit({
    actor,
    action: "OUTREACH_BYPASS_REMEDIATED",
    detail: `${bypass.id} remediated into the human approval queue for ${candidateId}. Direct outreach remains blocked; dispatch stays manual.`,
    payload: {
      bypassId: bypass.id,
      candidateId,
      draftId: draft?.id ?? null,
      status: "PENDING_HUMAN_APPROVAL",
    },
  });
  return {
    bypass: (await getBypasses()).find((row) => row.id === bypass.id),
    draft,
    candidate: await getCandidate(candidateId),
    audit: event,
    metrics: await getGovernanceMetrics(),
    status: 200 as const,
  };
}

export async function exportAuditReport() {
  await ensureSeeded();
  const [metrics, ledger, audit] = await Promise.all([getGovernanceMetrics(), getCaseLedger(), getAuditPayload()]);
  return {
    generatedAt: new Date().toISOString(),
    requisitionId: REQUISITION.id,
    metrics,
    ledger,
    auditChain: audit.events,
    verification: audit.verification,
  };
}

export function reportToCsv(report: Awaited<ReturnType<typeof exportAuditReport>>): string {
  const lines = [
    "section,key,value",
    `metrics,canonicalPathCompliancePct,${report.metrics.canonicalPathCompliancePct}`,
    `metrics,nonCanonicalBypassAttempts,${report.metrics.nonCanonicalBypassAttempts}`,
    `metrics,chainValid,${report.verification.valid}`,
  ];
  for (const [key, value] of Object.entries(report.metrics.deviations.byType)) {
    lines.push(`deviationType,${csv(key)},${value}`);
  }
  for (const row of report.ledger) {
    lines.push(
      `ledger,${csv(row.caseId)},${csv(
        [row.candidateId, row.hub, row.path, row.deviationType ?? "", row.currentStage, row.remediationStatus, row.linkedHash].join("|"),
      )}`,
    );
  }
  for (const event of report.auditChain) {
    lines.push(`audit,${event.seq},${csv([event.action, event.actor, event.hash].join("|"))}`);
  }
  return lines.join("\n");
}

function csv(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

export async function coordinateBot2(hiringManagerInput: string, actor = "Bot 2 · TA Coordinator & Hiring Ops") {
  await ensureSeeded();
  const manager = resolveHiringManager(hiringManagerInput);
  if (!manager) return { error: "HIRING_MANAGER_NOT_FOUND", status: 404 as const };

  const calendar = calendarFor(manager);
  const free = calendar.filter((slot) => slot.status === "FREE").slice(0, 3);
  if (free.length < 3) return { error: "NOT_ENOUGH_FREE_SLOTS", status: 409 as const };

  await sql("delete from calendar_holds where hiring_manager_id = $1", [manager.id]);
  const holds = [];
  for (const slot of free) {
    const id = `HOLD-${slot.id}`;
    await sql(
      `insert into calendar_holds
        (id, hiring_manager_id, hiring_manager_name, slot_id, hub, starts_at, ends_at, timezone_label, status, simulated)
       values ($1,$2,$3,$4,$5,$6,$7,$8,'PROVISIONAL_HOLD',true)`,
      [id, manager.id, manager.name, slot.id, manager.hub, slot.startsAt, slot.endsAt, slot.timezoneLabel],
    );
    slot.status = "PROVISIONAL_HOLD";
    holds.push({ ...slot, holdId: id, status: "PROVISIONAL_HOLD" as const });
  }

  const holdAudit = await appendAudit({
    actor,
    action: "CALENDAR_PROVISIONAL_HOLD",
    detail: `Simulated provisional holds placed for ${manager.name} (${manager.hub}): ${holds.map((slot) => slot.id).join(", ")}.`,
    payload: {
      hiringManagerId: manager.id,
      hiringManagerName: manager.name,
      hub: manager.hub,
      holds: holds.map((slot) => slot.id),
      status: "PROVISIONAL_HOLD",
      simulated: true,
    },
  });

  const eligible = (await getCandidates()).filter(
    (candidate) => candidate.recommendation === "STRONG_MATCH" && candidate.market.includes(manager.hub),
  );
  const drafts = [];
  for (const candidate of eligible) {
    const existing = (await getDrafts()).find(
      (draft) => draft.kind === "INTERVIEW" && draft.candidateId === candidate.id && draft.status === "PENDING_HUMAN_APPROVAL",
    );
    if (existing) {
      drafts.push(existing);
      continue;
    }
    const id = `IV-${candidate.id}-${Date.now().toString(36).toUpperCase()}`;
    const payload = {
      candidateId: candidate.id,
      hiringManager: manager,
      offeredSlots: holds,
      interviewKit: [
        "Confirm market coverage and relationship-book examples",
        "Probe regulatory ownership with anonymised scenarios",
        "Do not discuss protected attributes",
      ],
      externalDispatch: "MANUAL_ONLY",
    };
    await sql(
      `insert into drafts (id, kind, candidate_id, status, payload, dispatch_status)
       values ($1,'INTERVIEW',$2,'PENDING_HUMAN_APPROVAL',$3::jsonb,'MANUAL_DISPATCH_PENDING')`,
      [id, candidate.id, JSON.stringify(payload)],
    );
    await sql(`update candidates set status = 'INTERVIEW_DRAFT_PENDING', updated_at = now() where id = $1`, [candidate.id]);
    await sql(
      `update tasks set stage = 'HUMAN_APPROVAL', title = $2, owner_bot = 'Bot 2 · TA Coordinator & Hiring Ops', updated_at = now()
        where candidate_id = $1`,
      [candidate.id, `Human sign-off for interview draft ${id}`],
    );
    await appendAudit({
      actor,
      action: "INTERVIEW_DRAFT_CREATED",
      detail: `Interview invitation draft ${id} for ${candidate.id} offers 3 provisionally held slots with ${manager.name}. Pending human approval; invite not sent.`,
      payload: {
        draftId: id,
        candidateId: candidate.id,
        hiringManagerId: manager.id,
        offeredSlots: holds.map((slot) => slot.id),
        dispatch: "MANUAL_ONLY",
      },
    });
    const created = (await getDrafts()).find((row) => row.id === id);
    if (created) drafts.push(created);
  }

  return {
    hiringManager: manager,
    calendar,
    holds,
    drafts,
    holdAudit,
    status: 200 as const,
  };
}

export type { CalendarSlotView, HiringManager };
