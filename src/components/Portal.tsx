"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { handleOfflineRequest, offlineSnapshot, loadOfflineState } from "@/lib/offline-demo";
import { safeFetch } from "@/lib/safe-fetch";
import { AuditIncidentRow, localEventToIncident, sheetEventToIncident } from "./AuditIncidentRow";
import { BotsConsole } from "./BotsConsole";
import { ProcessFlow, type ProcessFlowData } from "./ProcessFlow";
import { RedactionPanel } from "./RedactionPanel";
import { ScoreGauge } from "./ScoreGauge";

type TabId = "manual" | "backlog" | "screening" | "approvals" | "governance" | "console";

interface Candidate {
  id: string;
  market: string;
  roleTitle: string;
  status: string;
  score: number | null;
  recommendation: string | null;
  biasRiskFlag: boolean;
  protectedNotesExcluded: string[];
  profile: {
    marketNotes: string;
    languages: string;
    portfolioSummary: string;
  };
  rubricBreakdown: Array<{ id: string; label: string; max: number; evidence: string; points: number }> | null;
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
    rawInput: { fullName: string; email: string; phone: string; address: string; age?: string };
    redactedOutput: Record<string, string>;
  } | null;
}

interface Task {
  id: string;
  candidateId: string;
  title: string;
  stage: string;
  status: string;
  ownerBot: string;
  slaDue: string;
}

interface Draft {
  id: string;
  kind: "SHORTLIST" | "INTERVIEW";
  candidateId: string;
  status: string;
  payload: Record<string, unknown>;
  signedOffBy: string | null;
  dispatchStatus: string;
}

interface Slot {
  id: string;
  market: string;
  startsAt: string;
  panel: string;
  mode: string;
}

interface AuditEvent {
  seq: number;
  eventId: string;
  occurredAt: string;
  actor: string;
  action: string;
  detail: string;
  prevHash: string;
  hash: string;
}

interface Bypass {
  id: string;
  status: string;
  source: string;
  summary: string;
  remediatedCandidateId: string | null;
  kind?: string;
}

interface LedgerRow {
  caseId: string;
  candidateId: string;
  hub: string;
  path: "CANONICAL" | "DEVIATION";
  deviationType: string | null;
  currentStage: string;
  remediationStatus: string;
  linkedHash: string;
}

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "manual", label: "Today's Manual Process" },
  { id: "backlog", label: "Live Backlog" },
  { id: "screening", label: "Blind Screening" },
  { id: "approvals", label: "Human Approval Queue" },
  { id: "governance", label: "Governance & Audit" },
  { id: "console", label: "Team Bots Console" },
];

let offlineMode = false;

async function api<T>(path: string, init?: RequestInit): Promise<{ status: number; data: T }> {
  const forced = typeof window !== "undefined" && window.localStorage.getItem("hsbc-ta-ops-force-offline") === "1";
  if (!forced) {
    const response = await safeFetch<T>(path, init);
    if (!response.unavailable) {
      offlineMode = false;
      return { status: response.status, data: response.data };
    }
  }
  offlineMode = true;
  const fallback = await handleOfflineRequest(path, init);
  return { status: fallback.status, data: fallback.data as T };
}

function applyOfflineSnapshot(
  setters: {
    setKpis: (value: { openTasks: number; blindScreened: number; pendingHumanApproval: number; auditIntegrity: string }) => void;
    setTasks: (value: never[]) => void;
    setCandidates: (value: never[]) => void;
    setEnterprise: (value: never) => void;
    setDrafts: (value: never[]) => void;
    setSlots: (value: never[]) => void;
    setEvents: (value: never[]) => void;
    setChainValid: (value: boolean) => void;
    setMetrics: (value: never) => void;
    setBypasses: (value: never[]) => void;
    setLedger: (value: never[]) => void;
  },
) {
  const snapshot = offlineSnapshot(loadOfflineState());
  setters.setKpis(snapshot.backlog.kpis);
  setters.setTasks(snapshot.backlog.tasks as never[]);
  setters.setCandidates(snapshot.backlog.candidates as never[]);
  setters.setEnterprise(snapshot.backlog.enterprise as never);
  setters.setDrafts(snapshot.drafts.drafts as never[]);
  setters.setSlots(snapshot.slots.slots as never[]);
  setters.setEvents(snapshot.audit.events as never[]);
  setters.setChainValid(true);
  setters.setMetrics(snapshot.governance.metrics as never);
  setters.setBypasses(snapshot.governance.bypasses as never[]);
  setters.setLedger(snapshot.governance.ledger as never[]);
}

function pillClass(status: string): string {
  if (["STRONG_MATCH", "VALID", "HUMAN_SIGNED_OFF", "SCREENED", "SHORTLIST_APPROVED", "INTERVIEW_APPROVED", "Interview Scheduled", "Shortlisted / Screened"].includes(status)) {
    return "ok";
  }
  if (["NEEDS_HUMAN_CLARIFICATION", "PENDING_HUMAN_APPROVAL", "PENDING_SCREENING", "OPEN"].includes(status)) {
    return "warn";
  }
  if (["NON_CANONICAL_BYPASS", "BROKEN", "FORBIDDEN_STATUS_TRANSITION"].includes(status)) return "bad";
  return "neutral";
}

export function Portal() {
  const [tab, setTab] = useState<TabId>("manual");
  const [manualStep, setManualStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "warn" | "bad" | "info"; text: string } | null>(null);
  const [kpis, setKpis] = useState({ openTasks: 4, blindScreened: 0, pendingHumanApproval: 0, auditIntegrity: "VALID" });
  const [tasks, setTasks] = useState<Task[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [chainValid, setChainValid] = useState(true);
  const [metrics, setMetrics] = useState({
    canonicalPathCompliancePct: 96.2,
    canonicalCases: 1366,
    nonCanonicalBypassAttempts: 54,
    breakdown: {
      zeroPiiBlindScreening: 0,
      humanApprovalDrafts: 0,
      validSha256Chain: true,
      offProcessBypass: 0,
      biasRejectionBlocked: 0,
      remediatedToCanonical: 0,
      outreachBypass: 0,
      skippedRubric: 0,
    },
    deviations: {
      byType: {} as Record<string, number>,
      byHub: {} as Record<string, number>,
      byActor: {} as Record<string, number>,
    },
    processFlow: null as ProcessFlowData | null,
    enterpriseCases: 1420,
    departmentCompliance: [] as Array<{ departmentId: string; department: string; canonicalPct: number; bypassCount: number; candidates: number }>,
    sheetSync: { ok: false, fetchedAt: "", fetchedAtCet: "", liveBypassCount: 0, liveCanonicalCount: 0, error: null as string | null },
  });
  const [sheetEvents, setSheetEvents] = useState<Array<{
    timestampCet: string;
    botName: string;
    actorRole: string;
    channel: string;
    eventType: string;
    toolsUsed: string;
    canonicalPath: string;
    piiDetected: string;
    summary: string;
    liveBypass: boolean;
    status: string;
    timestamp_cet?: string;
    bot_name?: string;
    actor_role?: string;
    event_type?: string;
    tools_used?: string;
    canonical_path?: string;
    pii_detected?: string;
  }>>([]);
  const [openIncidents, setOpenIncidents] = useState<Record<string, boolean>>({});
  const [enterprise, setEnterprise] = useState<{
    totals: { openRequisitions: number; activeCandidates: number; departments: number; hubs: number };
    hubs: string[];
    departments: Array<{ id: string; name: string; openReqs: number; candidates: number }>;
    requisitions: Array<{ id: string; title: string; departmentId: string; department: string; hub: string; hiringManager: string; slaStatus: string; candidateCount: number; spotlight?: boolean }>;
    candidates: Array<{ id: string; requisitionId: string; departmentId: string; hub: string; roleTitle: string; status: string; score: number | null }>;
  } | null>(null);
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [hubFilter, setHubFilter] = useState("ALL");
  const [reqFilter, setReqFilter] = useState("ALL");
  const [spotlightOnly, setSpotlightOnly] = useState(false);
  const [bypasses, setBypasses] = useState<Bypass[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [ledgerFilter, setLedgerFilter] = useState<"ALL" | "CANONICAL" | "DEVIATION">("ALL");
  const [selectedSlot, setSelectedSlot] = useState<Record<string, string>>({});
  const [offline, setOffline] = useState(false);

  const refresh = useCallback(async () => {
    const [backlog, draftRes, slotRes, auditRes, govRes] = await Promise.all([
      api<{ kpis: typeof kpis; tasks: Task[]; candidates: Candidate[]; enterprise: typeof enterprise }>("/api/backlog"),
      api<{ drafts: Draft[] }>("/api/drafts"),
      api<{ slots: Slot[] }>("/api/interview-slots"),
      api<{ events: AuditEvent[]; verification: { valid: boolean } }>("/api/audit"),
      api<{ metrics: typeof metrics; bypasses: Bypass[]; ledger: LedgerRow[] }>("/api/governance/metrics"),
    ]);
    if (!backlog.data?.kpis || !Array.isArray(backlog.data.candidates) || !Array.isArray(draftRes.data?.drafts)) {
      offlineMode = true;
      setOffline(true);
      applyOfflineSnapshot({
        setKpis,
        setTasks: setTasks as never,
        setCandidates: setCandidates as never,
        setEnterprise: setEnterprise as never,
        setDrafts: setDrafts as never,
        setSlots: setSlots as never,
        setEvents: setEvents as never,
        setChainValid,
        setMetrics: setMetrics as never,
        setBypasses: setBypasses as never,
        setLedger: setLedger as never,
      });
      setLoading(false);
      return;
    }
    setOffline(offlineMode);
    setKpis(backlog.data.kpis);
    setTasks(backlog.data.tasks ?? []);
    setCandidates(backlog.data.candidates);
    setEnterprise(backlog.data.enterprise);
    setDrafts(draftRes.data.drafts);
    setSlots(slotRes.data.slots ?? []);
    setEvents(auditRes.data.events ?? []);
    setChainValid(auditRes.data.verification?.valid ?? true);
    setMetrics(govRes.data.metrics ?? metrics);
    setBypasses(govRes.data.bypasses ?? []);
    setLedger(govRes.data.ledger ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh().catch(() => {
      offlineMode = true;
      setOffline(true);
      setLoading(false);
    });
  }, [refresh]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      safeFetch<{ kpis?: unknown }>("/api/backlog")
        .then((response) => {
          if (!response.unavailable && response.ok) {
            offlineMode = false;
            window.localStorage.removeItem("hsbc-ta-ops-force-offline");
            setOffline(false);
            refresh().catch(() => undefined);
          }
        })
        .catch(() => undefined);
    }, 20000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const syncAuditSheet = useCallback(async () => {
    const sheet = await api<{
      ok: boolean;
      events: typeof sheetEvents;
      fetchedAt: string;
      fetchedAtCet: string;
      liveBypassCount: number;
      error?: string;
    }>("/api/audit-sheet");
    const events = sheet.data.events ?? [];
    setSheetEvents(events);
    try {
      window.localStorage.setItem("hsbc-ta-ops-sheet-events", JSON.stringify(events));
    } catch {
      // Keep the in-memory sheet rows if local storage is unavailable.
    }
    await refresh();
  }, [refresh]);

  useEffect(() => {
    if (tab !== "governance" && tab !== "backlog" && tab !== "screening") return;
    syncAuditSheet().catch(() => undefined);
    const timer = window.setInterval(() => {
      syncAuditSheet().catch(() => undefined);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [tab, syncAuditSheet]);

  const pendingDrafts = useMemo(
    () => drafts.filter((draft) => draft.status === "PENDING_HUMAN_APPROVAL"),
    [drafts],
  );
  const signedDrafts = useMemo(
    () => drafts.filter((draft) => draft.status === "HUMAN_SIGNED_OFF"),
    [drafts],
  );
  const openBypass = bypasses.find((row) => row.status === "NON_CANONICAL_BYPASS");
  const openOutreach = bypasses.find((row) => row.status === "OUTREACH_INTERCEPTED");
  const filteredLedger = ledger.filter((row) => ledgerFilter === "ALL" || row.path === ledgerFilter);
  async function run(label: string, work: () => Promise<void>) {
    setBusy(label);
    try {
      await work();
      await refresh();
    } catch (error) {
      setNotice({ tone: "bad", text: error instanceof Error ? error.message : "Action failed" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-accent" />
        <div className="topbar-inner">
          <div className="brand">
            <svg className="hex-mark" viewBox="0 0 64 64" aria-hidden="true">
              <polygon points="32,4 58,18 58,46 32,60 6,46 6,18" fill="#DB0011" />
              <polygon points="32,14 49,23 49,41 32,50 15,41 15,23" fill="#ffffff" />
              <polygon points="32,22 42,27.5 42,36.5 32,42 22,36.5 22,27.5" fill="#DB0011" />
            </svg>
            <div>
              <h1>HSBC Retail Bank EMEA — TA Ops Portal</h1>
              <p>Blind Screening, Human-in-the-Loop Approvals & Canonical Governance</p>
            </div>
          </div>
          <div className="row">
            <button className="btn primary" onClick={() => setTab("console")}>
              Open Team Bots Console
            </button>
            <div className="badge">100% Simulated Demo Data · Zero Real PII</div>
            {offline ? <div className="badge offline-badge">Offline mode · local data</div> : null}
          </div>
        </div>
      </header>

      <section className="req-strip">
        <div className="req-card">
          <div>
            <span>Live Demo Spotlight · 1 of 48 reqs</span>
            <strong>REQ-EMEA-2026-401</strong>
            <div className="muted">Retail Banking Relationship Manager — Madrid & London</div>
          </div>
          <div>
            <span>Q1 hires</span>
            <strong>140+</strong>
          </div>
          <div>
            <span>SLA</span>
            <strong>5 business days</strong>
          </div>
          <div>
            <span>Control model</span>
            <strong>Zero auto-reject · Manual dispatch</strong>
          </div>
        </div>
      </section>

      <section className="bot-strip">
        <article className="bot-card">
          <div className="role">Bot 1</div>
          <h3>TA Intake & Blind Screening</h3>
          <p>Strips protected attributes and scores the published rubric with a deterministic engine.</p>
        </article>
        <article className="bot-card">
          <div className="role">Bot 2</div>
          <h3>TA Coordinator & Hiring Ops</h3>
          <p>Prepares shortlist and interview drafts. External dispatch stays manual after human sign-off.</p>
        </article>
        <article className="bot-card">
          <div className="role">Bot 3 · Read-only</div>
          <h3>TA Governance & Process Auditor</h3>
          <p>Reads compliance metrics and verifies the SHA-256 audit chain. No write path into hiring decisions.</p>
        </article>
      </section>

      <nav className="tabs" aria-label="Portal sections">
        {TABS.map((item) => (
          <button
            key={item.id}
            className={`tab ${tab === item.id ? "active" : ""}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <main className="main">
        {notice ? <div className={`notice ${notice.tone}`}>{notice.text}</div> : null}
        {loading ? <div className="panel">Loading simulated TA operations…</div> : null}

        {!loading && tab === "manual" ? (
          <section className="panel manual-landing">
            <div className="panel-head">
              <div>
                <h2>Today&apos;s Manual Process · Before Grok Bot</h2>
                <p className="muted">
                  Simulated enterprise baseline: 48 active requisitions, 140+ Q1 hires, 1,420+ candidates/quarter, 6 departments, 6 EMEA hubs
                  (London, Madrid, Paris, Frankfurt, Zurich, Dubai). About 1,065 recruiter hours/quarter are lost to manual PII
                  handling, spreadsheet rubric drift, and calendar ping-pong, with 0% bypass visibility.
                </p>
              </div>
              <button className="btn primary launch-cta" onClick={() => setTab("backlog")}>
                Launch Grok Bot Live Portal →
              </button>
            </div>

            <div className="enterprise-strip">
              <article><strong>48</strong><span>Active requisitions</span></article>
              <article><strong>140+</strong><span>Q1 hires</span></article>
              <article><strong>1,420+</strong><span>Candidates / quarter</span></article>
              <article><strong>6</strong><span>Departments</span></article>
              <article><strong>6</strong><span>EMEA hubs</span></article>
              <article><strong>~1,065</strong><span>Recruiter hours lost / quarter</span></article>
              <article><strong>0%</strong><span>Bypass visibility today</span></article>
            </div>

            <div className="contrast-bar">
              <article className="contrast-card today">
                <div className="label">Today</div>
                <strong>~45 min/candidate</strong>
                <p>High PII &amp; Bias Risk · 0% Bypass Visibility</p>
              </article>
              <article className="contrast-card future">
                <div className="label">With Grok Bot Team Bots</div>
                <strong>&lt; 3 min/candidate</strong>
                <p>HSBC Zero-PII Anonymizer MCP · 100% Human-in-the-Loop &amp; SHA-256 Audit</p>
              </article>
            </div>

            <div className="manual-steps">
              {[
                {
                  title: "Raw CVs via Email & Legacy ATS",
                  pain: "Unredacted PII exposed, manual downloads.",
                  detail: "Recruiters open inbox attachments and a legacy ATS with no modern API. Names, emails, phones, and addresses sit in the clear.",
                },
                {
                  title: "Manual Spreadsheet Rubric Scoring",
                  pain: "~25 min/CV, inconsistent criteria, unconscious bias exposure.",
                  detail: "Each CV is scored by hand in a spreadsheet. Criteria drift between recruiters, and protected attributes remain visible.",
                },
                {
                  title: "Back-and-Forth Calendar Ping-Pong",
                  pain: "6–10 emails/Slack pings with Madrid & London Hiring Managers to find 3 slots.",
                  detail: "Coordinators chase availability across hubs. Slots are not held, and candidates wait while threads stall.",
                },
                {
                  title: "Zero Governance Visibility",
                  pain: "Off-process CV bypasses invisible, no SHA-256 audit trail, 5-day SLA breached.",
                  detail: "A Hiring Manager can forward a raw CV off-process. There is no sealed audit chain and the 5-business-day SLA slips.",
                },
              ].map((step, index) => (
                <article className={`manual-step ${manualStep === index ? "active" : ""} ${manualStep > index ? "done" : ""}`} key={step.title}>
                  <div className="manual-step-num">{index + 1}</div>
                  <div>
                    <h3>{step.title}</h3>
                    <p className="pain">{step.pain}</p>
                    {manualStep === index ? <p>{step.detail}</p> : null}
                  </div>
                </article>
              ))}
            </div>

            <div className="row" style={{ marginTop: 14 }}>
              <button className="btn" disabled={manualStep === 0} onClick={() => setManualStep((step) => Math.max(0, step - 1))}>
                Previous step
              </button>
              <button
                className="btn primary"
                onClick={() => setManualStep((step) => (step >= 3 ? 0 : step + 1))}
              >
                {manualStep >= 3 ? "Replay 1 Candidate Manually" : "Run 1 Candidate Manually"}
              </button>
              <button className="btn primary launch-cta" onClick={() => setTab("backlog")}>
                Launch Grok Bot Live Portal →
              </button>
            </div>
          </section>
        ) : null}

        {!loading && tab === "backlog" ? (
          <>
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2>Enterprise EMEA Portfolio Summary</h2>
                  <p className="muted">48 open requisitions · 140+ Q1 hires · 1,420 active candidates · 6 departments · 6 hubs. Simulated and anonymized.</p>
                </div>
                <button
                  className={`btn ${spotlightOnly ? "primary" : ""}`}
                  onClick={() => {
                    setSpotlightOnly((value) => !value);
                    setReqFilter("ALL");
                  }}
                >
                  Live Demo Spotlight · 1 of 48 reqs: REQ-EMEA-2026-401
                </button>
              </div>
              <div className="dept-bars">
                {(enterprise?.departments ?? []).map((department) => (
                  <button
                    key={department.id}
                    className={`dept-bar ${deptFilter === department.id ? "active" : ""}`}
                    onClick={() => setDeptFilter(department.id)}
                  >
                    <span>{department.name}</span>
                    <div className="bar"><span style={{ width: `${(department.candidates / 384) * 100}%` }} /></div>
                    <strong>{department.openReqs} reqs · {department.candidates}</strong>
                  </button>
                ))}
              </div>
              <div className="filter-row">
                <button className={`btn ${deptFilter === "ALL" ? "primary" : ""}`} onClick={() => setDeptFilter("ALL")}>All departments</button>
                {(enterprise?.hubs ?? []).map((hub) => (
                  <button key={hub} className={`btn ${hubFilter === hub ? "primary" : ""}`} onClick={() => setHubFilter(hubFilter === hub ? "ALL" : hub)}>
                    {hub}
                  </button>
                ))}
                <select value={reqFilter} onChange={(event) => setReqFilter(event.target.value)}>
                  <option value="ALL">All requisitions</option>
                  {(enterprise?.requisitions ?? []).map((req) => (
                    <option key={req.id} value={req.id}>{req.id} · {req.title}</option>
                  ))}
                </select>
              </div>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Requisition</th>
                      <th>Department</th>
                      <th>Hub</th>
                      <th>Hiring Manager</th>
                      <th>SLA</th>
                      <th>Candidates</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(enterprise?.requisitions ?? [])
                      .filter((req) => (deptFilter === "ALL" || req.departmentId === deptFilter) && (hubFilter === "ALL" || req.hub === hubFilter) && (reqFilter === "ALL" || req.id === reqFilter) && (!spotlightOnly || req.spotlight))
                      .map((req) => (
                        <tr key={req.id}>
                          <td className="wrap">{req.id}<div className="muted">{req.title}</div></td>
                          <td className="wrap">{req.department}</td>
                          <td>{req.hub}</td>
                          <td className="wrap">{req.hiringManager}</td>
                          <td><span className={`pill ${req.slaStatus === "ON_TRACK" ? "ok" : req.slaStatus === "AT_RISK" ? "warn" : "bad"}`}>{req.slaStatus}</span></td>
                          <td>{req.candidateCount}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              <div className="visual-card-grid" style={{ marginTop: 12 }}>
                {spotlightOnly
                  ? candidates
                      .filter((candidate) => ["CAND-101", "CAND-102", "CAND-103", "CAND-104"].includes(candidate.id))
                      .map((candidate) => (
                        <article className="visual-candidate" key={candidate.id}>
                          <ScoreGauge score={candidate.score} />
                          <div>
                            <div className="row">
                              <strong>{candidate.id}</strong>
                              <span className="hub-badge">{candidate.market}</span>
                              <span className={`pill ${pillClass(candidate.status)}`}>{candidate.status}</span>
                              {candidate.recommendation ? (
                                <span className={`pill ${pillClass(candidate.recommendation)}`}>{candidate.recommendation}</span>
                              ) : null}
                              {candidate.sheetSync?.applied ? <span className="pill info">Live Sheet Sync</span> : null}
                            </div>
                            <p className="muted">{candidate.roleTitle}</p>
                            {candidate.sheetSync?.applied ? (
                              <p className="muted">
                                {candidate.sheetSync.slotCode ? `${candidate.sheetSync.slotCode} · ` : ""}
                                {candidate.sheetSync.timestampCet}
                              </p>
                            ) : null}
                          </div>
                        </article>
                      ))
                  : (enterprise?.candidates ?? [])
                      .filter((candidate) => (deptFilter === "ALL" || candidate.departmentId === deptFilter) && (hubFilter === "ALL" || candidate.hub === hubFilter) && (reqFilter === "ALL" || candidate.requisitionId === reqFilter))
                      .map((candidate) => {
                        const live = candidates.find((row) => row.id === candidate.id);
                        const status = live?.status ?? candidate.status;
                        return (
                        <article className="visual-candidate" key={candidate.id}>
                          <ScoreGauge score={live?.score ?? candidate.score} />
                          <div>
                            <div className="row">
                              <strong>{candidate.id}</strong>
                              <span className="hub-badge">{candidate.hub}</span>
                              <span className={`pill ${pillClass(status)}`}>{status}</span>
                              {live?.recommendation ? (
                                <span className={`pill ${pillClass(live.recommendation)}`}>{live.recommendation}</span>
                              ) : null}
                              {live?.sheetSync?.applied ? <span className="pill info">Live Sheet Sync</span> : null}
                            </div>
                            <p className="muted">{candidate.roleTitle}</p>
                            {live?.sheetSync?.applied ? (
                              <p className="muted">
                                {live.sheetSync.slotCode ? `${live.sheetSync.slotCode} · ` : ""}
                                {live.sheetSync.timestampCet}
                              </p>
                            ) : null}
                          </div>
                        </article>
                        );
                      })}
              </div>
            </section>
            <div className="kpi-grid">
              <article className="kpi">
                <div className="label">Open Tasks</div>
                <div className="value">{kpis.openTasks}</div>
                <div className="hint">Operational queue for REQ-EMEA-2026-401</div>
              </article>
              <article className="kpi">
                <div className="label">Blind-Screened</div>
                <div className="value">{kpis.blindScreened}</div>
                <div className="hint">Candidates scored on the Zero-PII rubric</div>
              </article>
              <article className="kpi">
                <div className="label">Pending Human Approval</div>
                <div className="value">{kpis.pendingHumanApproval}</div>
                <div className="hint">Drafts waiting for recruiter sign-off</div>
              </article>
              <article className="kpi">
                <div className="label">Audit Integrity</div>
                <div className="value">{kpis.auditIntegrity}</div>
                <div className="hint">SHA-256 hash-chain status</div>
              </article>
            </div>
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2>Live operational backlog</h2>
                  <p className="muted">Four anonymized candidates pre-seeded for Madrid and London coverage.</p>
                </div>
              </div>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Task</th>
                      <th>Candidate</th>
                      <th>Stage</th>
                      <th>Owner</th>
                      <th>Status</th>
                      <th>SLA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tasks.map((task) => (
                      <tr key={task.id}>
                        <td className="wrap">{task.title}</td>
                        <td>{task.candidateId}</td>
                        <td>{task.stage}</td>
                        <td>{task.ownerBot}</td>
                        <td>
                          <span className={`pill ${pillClass(task.status)}`}>{task.status}</span>
                        </td>
                        <td>{task.slaDue}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : null}

        {!loading && tab === "screening" ? (
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Blind Screening</h2>
                <p className="muted">
                  Deterministic rubric for Retail Banking Relationship Manager. Protected attributes never enter the score.
                </p>
              </div>
              <button
                className="btn danger"
                disabled={busy !== null}
                onClick={() =>
                  run("bias", async () => {
                    const result = await api<{ error: string; code: string; message: string }>(
                      "/api/governance/simulate-bias-rejection",
                      { method: "POST", body: JSON.stringify({ candidateId: "CAND-104" }) },
                    );
                    setNotice({
                      tone: "bad",
                      text: `HTTP ${result.status} ${result.data.error} / ${result.data.code}. ${result.data.message}`,
                    });
                  })
                }
              >
                Simulate Bias Rejection Attack
              </button>
            </div>
            <div className="candidate-grid">
              {candidates.map((candidate) => (
                <article className="candidate-card visual" key={candidate.id}>
                  <div className="candidate-visual-head">
                    <ScoreGauge score={candidate.score} />
                    <div>
                      <div className="row">
                        <h3>{candidate.id}</h3>
                        <span className="hub-badge">{candidate.market}</span>
                        <span className={`pill ${pillClass(candidate.status)}`}>{candidate.status}</span>
                        {candidate.sheetSync?.applied ? <span className="pill info">Live Sheet Sync</span> : null}
                        {candidate.biasRiskFlag ? <span className="pill bad">BIAS_RISK_FLAG</span> : null}
                      </div>
                      {candidate.recommendation ? (
                        <span className={`pill ${pillClass(candidate.recommendation)}`}>{candidate.recommendation}</span>
                      ) : null}
                      <ol className="timeline">
                        <li className="done">Intake</li>
                        <li className={candidate.foundryRedaction ? "done" : ""}>HSBC Zero-PII MCP</li>
                        <li className={candidate.score != null || candidate.status === "Shortlisted / Screened" || candidate.status === "Interview Scheduled" ? "done" : ""}>Blind Screening</li>
                        <li className={candidate.status === "Interview Scheduled" ? "done" : ""}>
                          {candidate.status === "Interview Scheduled" ? "Interview Scheduled" : "Human Approval"}
                        </li>
                      </ol>
                      {candidate.sheetSync?.applied ? (
                        <p className="muted">
                          Live Sheet Sync · {candidate.sheetSync.timestampCet}
                          {candidate.sheetSync.slotCode ? ` · ${candidate.sheetSync.slotCode}` : ""}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <p className="muted">{candidate.profile.marketNotes}</p>
                  <RedactionPanel redaction={candidate.foundryRedaction} />
                  {candidate.protectedNotesExcluded.length > 0 ? (
                    <div className="notice warn">{candidate.protectedNotesExcluded.join(" ")}</div>
                  ) : null}
                  {candidate.rubricBreakdown ? (
                    <ul className="breakdown visual-bars">
                      {candidate.rubricBreakdown.map((row) => (
                        <li key={row.id}>
                          <span>
                            {row.label}
                            <div className="bar">
                              <span style={{ width: `${(row.points / row.max) * 100}%` }} />
                            </div>
                          </span>
                          <strong>
                            {row.points}/{row.max}
                          </strong>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="row" style={{ marginTop: 12 }}>
                    <button
                      className="btn primary"
                      disabled={busy !== null || candidate.status === "NON_CANONICAL_BYPASS"}
                      onClick={() =>
                        run(`score-${candidate.id}`, async () => {
                          const result = await api<{ candidate: Candidate }>(`/api/candidates/${candidate.id}/score`, {
                            method: "POST",
                            body: JSON.stringify({ actor: "Bot 1 · TA Intake & Blind Screening" }),
                          });
                          const scored = result.data.candidate;
                          setNotice({
                            tone: scored.biasRiskFlag ? "warn" : "ok",
                            text: `${scored.id} scored ${scored.score}/100 ${scored.recommendation}${
                              scored.biasRiskFlag ? " · BIAS_RISK_FLAG raised; age note excluded from score." : "."
                            }`,
                          });
                        })
                      }
                    >
                      Run Blind Screen
                    </button>
                    {candidate.recommendation === "STRONG_MATCH" ? (
                      <button
                        className="btn"
                        disabled={busy !== null}
                        onClick={() =>
                          run(`shortlist-${candidate.id}`, async () => {
                            await api("/api/shortlist-draft", {
                              method: "POST",
                              body: JSON.stringify({ candidateId: candidate.id }),
                            });
                            setNotice({
                              tone: "info",
                              text: `Shortlist draft for ${candidate.id} is pending human approval. Nothing was sent externally.`,
                            });
                            setTab("approvals");
                          })
                        }
                      >
                        Create Shortlist Draft
                      </button>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          </section>
        ) : null}

        {!loading && tab === "approvals" ? (
          <>
            <section className="panel">
              <h2>Human Approval Queue</h2>
              <p className="muted">
                Shortlist and interview drafts stay pending until a person signs off. Sign-off records the decision and
                leaves external dispatch manual.
              </p>
              {pendingDrafts.length === 0 ? <div className="notice info">No drafts are waiting for human sign-off.</div> : null}
              <div className="draft-grid">
                {pendingDrafts.map((draft) => (
                  <article className="draft-card" key={draft.id}>
                    <div className="row">
                      <h3>
                        {draft.kind} · {draft.candidateId}
                      </h3>
                      <span className="pill warn">{draft.status}</span>
                    </div>
                    <p className="muted">Dispatch status: {draft.dispatchStatus}</p>
                    <button
                      className="btn primary"
                      disabled={busy !== null}
                      onClick={() =>
                        run(`sign-${draft.id}`, async () => {
                          await api("/api/drafts/sign-off", {
                            method: "POST",
                            body: JSON.stringify({ draftId: draft.id, actor: "HSBC TA Recruiter" }),
                          });
                          setNotice({
                            tone: "ok",
                            text: `Human sign-off recorded for ${draft.id}. External dispatch remains manual and was not sent.`,
                          });
                        })
                      }
                    >
                      Record Human Sign-off
                    </button>
                  </article>
                ))}
              </div>
            </section>
            <section className="panel">
              <h2>Signed-off drafts · manual dispatch only</h2>
              {signedDrafts.length === 0 ? <p className="muted">No signed-off drafts yet.</p> : null}
              <div className="draft-grid">
                {signedDrafts.map((draft) => (
                  <article className="draft-card" key={draft.id}>
                    <div className="row">
                      <h3>
                        {draft.kind} · {draft.candidateId}
                      </h3>
                      <span className="pill ok">{draft.status}</span>
                    </div>
                    <p>
                      Signed off by {draft.signedOffBy}. Dispatch remains <strong>{draft.dispatchStatus}</strong>.
                    </p>
                    {draft.kind === "SHORTLIST" ? (
                      <div className="row">
                        <select
                          value={selectedSlot[draft.candidateId] ?? ""}
                          onChange={(event) =>
                            setSelectedSlot((current) => ({ ...current, [draft.candidateId]: event.target.value }))
                          }
                        >
                          <option value="">Select interview slot</option>
                          {slots.map((slot) => (
                            <option key={slot.id} value={slot.id}>
                              {slot.id} · {slot.market} · {slot.startsAt} · {slot.mode}
                            </option>
                          ))}
                        </select>
                        <button
                          className="btn"
                          disabled={busy !== null || !selectedSlot[draft.candidateId]}
                          onClick={() =>
                            run(`interview-${draft.candidateId}`, async () => {
                              await api("/api/interview-draft", {
                                method: "POST",
                                body: JSON.stringify({
                                  candidateId: draft.candidateId,
                                  slotId: selectedSlot[draft.candidateId],
                                }),
                              });
                              setNotice({
                                tone: "info",
                                text: `Interview draft for ${draft.candidateId} is pending human approval. Invite was not sent.`,
                              });
                            })
                          }
                        >
                          Create Interview Draft
                        </button>
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            </section>
          </>
        ) : null}

        {!loading && tab === "governance" ? (
          <>
            <section className="panel sheet-sync">
              <div className="panel-head">
                <div>
                  <h2>Live Sheet Sync</h2>
                  <p className="muted">
                    Governance KPIs stay on the enterprise baseline of 1,420 cases, 1,366 canonical cases, 54 historical bypasses, and 96.2% compliance.
                    Only new live Google Sheet rows move those counters. Reset Demo returns them to the baseline.
                  </p>
                </div>
                <div className="row">
                  <span className={`pill ${metrics.sheetSync.ok ? "ok" : "warn"}`}>
                    {metrics.sheetSync.ok ? "Live Sheet Sync" : "Sheet fallback"}
                  </span>
                  <span className="muted">Last synced {metrics.sheetSync.fetchedAtCet || "pending"}</span>
                  <button className="btn" disabled={busy !== null} onClick={() => run("sheet-sync", syncAuditSheet)}>
                    Refresh
                  </button>
                </div>
              </div>
              <p className="muted">
                {metrics.sheetSync.ok
                  ? `${metrics.sheetSync.liveCanonicalCount ?? 0} live canonical event${(metrics.sheetSync.liveCanonicalCount ?? 0) === 1 ? "" : "s"} and ${metrics.sheetSync.liveBypassCount} live sheet bypass${metrics.sheetSync.liveBypassCount === 1 ? "" : "es"} added on top of the baseline.`
                  : metrics.sheetSync.error ?? "Google Sheet is temporarily unreachable. Showing the enterprise baseline only."}
              </p>
            </section>
            <div className="kpi-grid">
              <article className="kpi">
                <div className="label">Canonical Path Compliance</div>
                <div className="value">{metrics.canonicalPathCompliancePct.toFixed(1)}%</div>
                <div className="hint">{metrics.canonicalCases ?? 1366} canonical cases · baseline 96.2% plus live sheet events</div>
              </article>
              <article className="kpi">
                <div className="label">Non-Canonical / Bypass Attempts</div>
                <div className="value">{metrics.nonCanonicalBypassAttempts}</div>
                <div className="hint">54 historical bypasses plus live sheet bypasses only</div>
              </article>
              <article className="kpi">
                <div className="label">SHA-256 Chain</div>
                <div className="value">{chainValid ? "VALID" : "BROKEN"}</div>
                <div className="hint">Verified across {events.length} sealed events</div>
              </article>
              <article className="kpi">
                <div className="label">Blocked Policy Attempts</div>
                <div className="value">{metrics.breakdown.biasRejectionBlocked}</div>
                <div className="hint">Bias rejection attacks stopped by governance</div>
              </article>
            </div>
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2>Canonical path controls</h2>
                  <p className="muted">
                    Canonical work is Zero-PII blind screening, a human approval draft, and a valid SHA-256 chain.
                  </p>
                </div>
                <div className="row">
                  <button
                    className="btn danger"
                    disabled={busy !== null}
                    onClick={() =>
                      run("bypass", async () => {
                        const result = await api<{ metrics: typeof metrics }>("/api/governance/simulate-bypass", {
                          method: "POST",
                          body: JSON.stringify({}),
                        });
                        setNotice({
                          tone: "warn",
                          text: `Off-process CV quarantined as NON_CANONICAL_BYPASS. Compliance is now ${result.data.metrics.canonicalPathCompliancePct}%.`,
                        });
                      })
                    }
                  >
                    Simulate Off-Process CV Bypass
                  </button>
                  <button
                    className="btn danger"
                    disabled={busy !== null}
                    onClick={() =>
                      run("outreach", async () => {
                        const result = await api<{ metrics: typeof metrics }>("/api/governance/simulate-outreach-bypass", {
                          method: "POST",
                          body: JSON.stringify({ candidateId: "CAND-102" }),
                        });
                        setNotice({
                          tone: "warn",
                          text: `Direct outreach intercepted. Compliance is now ${result.data.metrics.canonicalPathCompliancePct}%.`,
                        });
                      })
                    }
                  >
                    Simulate Direct Outreach Bypass
                  </button>
                  <button
                    className="btn primary"
                    disabled={busy !== null || !openBypass}
                    onClick={() =>
                      run("remediate", async () => {
                        await api("/api/governance/remediate-bypass", {
                          method: "POST",
                          body: JSON.stringify({ bypassId: openBypass?.id }),
                        });
                        setNotice({
                          tone: "ok",
                          text: "Bypass packet stripped of PII and routed to canonical blind screening as PENDING_SCREENING. Historical bypass remains in the audit log.",
                        });
                      })
                    }
                  >
                    Route to Canonical Blind Screening
                  </button>
                  <button
                    className="btn primary"
                    disabled={busy !== null || !openOutreach}
                    onClick={() =>
                      run("remediate-outreach", async () => {
                        await api("/api/governance/remediate-outreach-bypass", {
                          method: "POST",
                          body: JSON.stringify({ bypassId: openOutreach?.id }),
                        });
                        setNotice({
                          tone: "ok",
                          text: "Intercepted outreach remediated into the human approval queue. Dispatch remains manual.",
                        });
                      })
                    }
                  >
                    Remediate Outreach to Approval Queue
                  </button>
                  <button
                    className="btn"
                    disabled={busy !== null}
                    onClick={() => {
                      if (offline) {
                        const blob = new Blob([JSON.stringify(offlineSnapshot(loadOfflineState()).governance, null, 2)], { type: "application/json" });
                        const url = URL.createObjectURL(blob);
                        const link = document.createElement("a");
                        link.href = url;
                        link.download = "ta-ops-audit-report.json";
                        link.click();
                        URL.revokeObjectURL(url);
                        return;
                      }
                      window.location.href = "/api/governance/export?format=json";
                    }}
                  >
                    Export Audit Report JSON
                  </button>
                  <button
                    className="btn"
                    disabled={busy !== null}
                    onClick={() => {
                      if (offline) {
                        const blob = new Blob([JSON.stringify(offlineSnapshot(loadOfflineState()).governance, null, 2)], { type: "application/json" });
                        const url = URL.createObjectURL(blob);
                        const link = document.createElement("a");
                        link.href = url;
                        link.download = "ta-ops-audit-report.json";
                        link.click();
                        URL.revokeObjectURL(url);
                        return;
                      }
                      window.location.href = "/api/governance/export?format=csv";
                    }}
                  >
                    Export Audit Report CSV
                  </button>
                </div>
              </div>
              <ul className="breakdown">
                <li>
                  <span>Zero-PII blind screening events</span>
                  <strong>{metrics.breakdown.zeroPiiBlindScreening}</strong>
                </li>
                <li>
                  <span>Human approval drafts</span>
                  <strong>{metrics.breakdown.humanApprovalDrafts}</strong>
                </li>
                <li>
                  <span>Valid SHA-256 chain</span>
                  <strong>{metrics.breakdown.validSha256Chain ? "Yes" : "No"}</strong>
                </li>
                <li>
                  <span>Off-process CV bypass attempts</span>
                  <strong>{metrics.breakdown.offProcessBypass}</strong>
                </li>
                <li>
                  <span>Remediated to canonical screening</span>
                  <strong>{metrics.breakdown.remediatedToCanonical}</strong>
                </li>
              </ul>
              {bypasses.map((bypass) => (
                <div
                  className={`notice ${
                    bypass.status === "NON_CANONICAL_BYPASS" || bypass.status === "OUTREACH_INTERCEPTED" ? "warn" : "ok"
                  }`}
                  key={bypass.id}
                >
                  {bypass.id} · {bypass.status} · {bypass.summary}
                  {bypass.remediatedCandidateId ? ` · routed as ${bypass.remediatedCandidateId}` : ""}
                </div>
              ))}
            </section>
            <ProcessFlow flow={metrics.processFlow} />
            <section className="panel">
              <h2>Department Compliance Breakdown</h2>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Department</th>
                      <th>Canonical %</th>
                      <th>Bypass count</th>
                      <th>Candidates</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.departmentCompliance.map((row) => (
                      <tr key={row.departmentId}>
                        <td className="wrap">{row.department}</td>
                        <td>
                          <div className="bar"><span style={{ width: `${row.canonicalPct}%` }} /></div>
                          {row.canonicalPct}%
                        </td>
                        <td>{row.bypassCount}</td>
                        <td>{row.candidates}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="panel">
              <h2>Canonical vs. Non-Canonical Breakdown</h2>
              <div className="breakdown-grid">
                <div>
                  <h3>Deviation Type</h3>
                  <ul className="breakdown">
                    {Object.entries(metrics.deviations.byType).map(([label, value]) => (
                      <li key={label}>
                        <span>{label}</span>
                        <strong>{value}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3>Hub</h3>
                  <ul className="breakdown">
                    {Object.entries(metrics.deviations.byHub).map(([label, value]) => (
                      <li key={label}>
                        <span>{label}</span>
                        <strong>{value}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3>Actor</h3>
                  <ul className="breakdown">
                    {Object.entries(metrics.deviations.byActor).map(([label, value]) => (
                      <li key={label}>
                        <span>{label}</span>
                        <strong>{value}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2>Case Compliance Ledger</h2>
                  <p className="muted">Each case shows path, stage, remediation status, and the linked SHA-256 hash.</p>
                </div>
                <select value={ledgerFilter} onChange={(event) => setLedgerFilter(event.target.value as typeof ledgerFilter)}>
                  <option value="ALL">All cases</option>
                  <option value="CANONICAL">Canonical path</option>
                  <option value="DEVIATION">Deviation</option>
                </select>
              </div>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Case</th>
                      <th>Candidate</th>
                      <th>Hub</th>
                      <th>Path</th>
                      <th>Deviation</th>
                      <th>Stage</th>
                      <th>Remediation</th>
                      <th>SHA-256</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLedger.map((row) => (
                      <tr key={row.caseId}>
                        <td>{row.caseId}</td>
                        <td>{row.candidateId}</td>
                        <td>{row.hub}</td>
                        <td>
                          <span className={`pill ${row.path === "CANONICAL" ? "ok" : "bad"}`}>{row.path}</span>
                        </td>
                        <td className="wrap">{row.deviationType ?? "—"}</td>
                        <td>{row.currentStage}</td>
                        <td className="wrap">{row.remediationStatus}</td>
                        <td className="hash">{row.linkedHash.slice(0, 16)}…</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2>SHA-256 Audit Log</h2>
                  <p className="muted">Each event seals the previous hash. Bot 3 can verify the chain and cannot rewrite it.</p>
                </div>
                <div className="row">
                  <button
                    className="btn"
                    disabled={busy !== null}
                    onClick={() =>
                      run("verify", async () => {
                        const result = await api<{ verification: { valid: boolean; length: number; headHash: string } }>(
                          "/api/audit/verify",
                          { method: "POST", body: JSON.stringify({}) },
                        );
                        setNotice({
                          tone: result.data.verification.valid ? "ok" : "bad",
                          text: result.data.verification.valid
                            ? `Hash chain VALID · ${result.data.verification.length} events · head ${result.data.verification.headHash}`
                            : "Hash chain verification failed.",
                        });
                      })
                    }
                  >
                    Verify Hash Chain
                  </button>
                  <button
                    className="btn primary"
                    disabled={busy !== null}
                    onClick={() =>
                      run("reset", async () => {
                        await api("/api/reset", { method: "POST", body: JSON.stringify({}) });
                        setNotice({
                          tone: "ok",
                          text: "Demo reset: headline counters are back to the 96.2% baseline. New live Google Sheet rows will move them again.",
                        });
                        setTab("backlog");
                      })
                    }
                  >
                    Reset Demo
                  </button>
                </div>
              </div>
              <div className="audit-list">
                {sheetEvents
                  .slice()
                  .reverse()
                  .map((event, index) => {
                    const incident = sheetEventToIncident(event, index);
                    return (
                      <AuditIncidentRow
                        key={incident.id}
                        incident={incident}
                        open={Boolean(openIncidents[incident.id])}
                        onToggle={() =>
                          setOpenIncidents((current) => ({ ...current, [incident.id]: !current[incident.id] }))
                        }
                      />
                    );
                  })}
                {events
                  .slice()
                  .reverse()
                  .map((event) => {
                    const incident = localEventToIncident(event);
                    return (
                      <AuditIncidentRow
                        key={incident.id}
                        incident={incident}
                        open={Boolean(openIncidents[incident.id])}
                        onToggle={() =>
                          setOpenIncidents((current) => ({ ...current, [incident.id]: !current[incident.id] }))
                        }
                      />
                    );
                  })}
              </div>
            </section>
          </>
        ) : null}

        {!loading && tab === "console" ? <BotsConsole onMutated={refresh} /> : null}
      </main>
      <p className="footer-note">
        Simulated executive demo for HSBC Retail Bank EMEA Talent Acquisition. No real candidate PII is stored or displayed.
        Grok Bot Team Bots consume the CORS JSON API under human-in-the-loop controls.
      </p>
    </div>
  );
}
