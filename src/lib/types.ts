export type CandidateStatus =
  | "PENDING_SCREENING"
  | "SCREENED"
  | "PENDING_HUMAN_APPROVAL"
  | "SHORTLIST_APPROVED"
  | "INTERVIEW_DRAFT_PENDING"
  | "INTERVIEW_APPROVED"
  | "NON_CANONICAL_BYPASS"
  | "NEEDS_HUMAN_CLARIFICATION";

export type Recommendation = "STRONG_MATCH" | "NEEDS_HUMAN_CLARIFICATION" | null;

export interface RubricCriterion {
  id: string;
  label: string;
  max: number;
  evidence: string;
  points: number;
}

export interface CandidateProfile {
  yearsRetailRm: number;
  portfolioSummary: string;
  regulatorySummary: string;
  languages: string;
  commercialSummary: string;
  digitalSummary: string;
  marketNotes: string;
  rubricPoints: Record<string, number>;
  evidence: Record<string, string>;
}

export interface CandidateRecord {
  id: string;
  market: string;
  roleTitle: string;
  status: string;
  score: number | null;
  recommendation: string | null;
  biasRiskFlag: boolean;
  protectedNotesExcluded: string[];
  profile: CandidateProfile;
  rubricBreakdown: RubricCriterion[] | null;
  screenedAt: string | null;
  sheetSync?: {
    applied: boolean;
    stage: string;
    slotCode: string | null;
    score: number | null;
    outcome: string | null;
    timestampCet: string;
    eventType: string;
    actorRole: string;
  } | null;
  foundryRedaction?: {
    candidateId: string;
    endpoint: string;
    simulated: true;
    latencyMs: number;
    redactionCount: number;
    rawInput: {
      fullName: string;
      email: string;
      phone: string;
      address: string;
      age?: string;
    };
    redactedOutput: Record<string, string>;
  } | null;
}

export interface TaskRecord {
  id: string;
  candidateId: string;
  title: string;
  stage: string;
  status: string;
  ownerBot: string;
  slaDue: string;
}

export interface DraftRecord {
  id: string;
  kind: "SHORTLIST" | "INTERVIEW";
  candidateId: string;
  status: string;
  payload: Record<string, unknown>;
  signedOffBy: string | null;
  signedOffAt: string | null;
  dispatchStatus: string;
  createdAt: string;
}

export interface InterviewSlot {
  id: string;
  market: string;
  startsAt: string;
  endsAt: string;
  panel: string;
  mode: string;
}

export interface BypassRecord {
  id: string;
  status: string;
  source: string;
  summary: string;
  remediatedCandidateId: string | null;
  createdAt: string;
  remediatedAt: string | null;
  kind: string;
  hub: string;
  actor: string;
  candidateId: string | null;
}

export interface DeviationBreakdown {
  byType: Record<string, number>;
  byHub: Record<string, number>;
  byActor: Record<string, number>;
}

export interface CaseLedgerRow {
  caseId: string;
  candidateId: string;
  hub: string;
  path: "CANONICAL" | "DEVIATION";
  deviationType: string | null;
  currentStage: string;
  remediationStatus: string;
  linkedHash: string;
}

export interface ProcessFlowStep {
  id: string;
  label: string;
  count: number;
  pct: number;
}

export interface ProcessFlowBranch {
  id: string;
  label: string;
  path: "CANONICAL" | "DEVIATION";
  count: number;
  pct: number;
  steps: ProcessFlowStep[];
}

export interface ProcessFlow {
  totalCases: number;
  branches: ProcessFlowBranch[];
}

export interface AuditEvent {
  seq: number;
  eventId: string;
  occurredAt: string;
  actor: string;
  action: string;
  detail: string;
  payload: Record<string, unknown>;
  prevHash: string;
  hash: string;
}

export interface BacklogKpis {
  openTasks: number;
  blindScreened: number;
  pendingHumanApproval: number;
  auditIntegrity: "VALID" | "BROKEN";
}

export interface GovernanceMetrics {
  canonicalPathCompliancePct: number;
  canonicalCases: number;
  nonCanonicalBypassAttempts: number;
  canonicalEvents: number;
  blockedPolicyAttempts: number;
  chainValid: boolean;
  breakdown: {
    zeroPiiBlindScreening: number;
    humanApprovalDrafts: number;
    validSha256Chain: boolean;
    offProcessBypass: number;
    biasRejectionBlocked: number;
    remediatedToCanonical: number;
    outreachBypass: number;
    skippedRubric: number;
  };
  deviations: DeviationBreakdown;
  processFlow: ProcessFlow;
  enterpriseCases: number;
  departmentCompliance: Array<{
    departmentId: string;
    department: string;
    canonicalPct: number;
    bypassCount: number;
    candidates: number;
  }>;
  sheetSync: {
    ok: boolean;
    fetchedAt: string;
    fetchedAtCet: string;
    liveBypassCount: number;
    liveCanonicalCount: number;
    error: string | null;
  };
}
