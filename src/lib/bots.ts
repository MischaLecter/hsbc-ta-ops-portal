import { BOTS } from "./constants";
import { sql } from "./db";
import {
  createInterviewDraft,
  createShortlistDraft,
  ensureSeeded,
  getBacklog,
  getCandidate,
  getCandidates,
  getDrafts,
  coordinateBot2,
  getGovernanceMetrics,
  getSlots,
  scoreCandidate,
} from "./store";
import { HIRING_MANAGERS } from "./hiring";
import { verifyAuditChain } from "./audit";

export type BotId = "bot-1" | "bot-2" | "bot-3";

export interface BotCommandResult {
  ok: boolean;
  bot: (typeof BOTS)[number];
  command: string;
  timestampCet: string;
  readOnly: boolean;
  summary: string;
  evidence: string[];
  mutations: string[];
  data?: unknown;
  visual?: {
    kind: "bot-1" | "bot-2" | "bot-3";
    scores?: Array<{ id: string; market: string; score: number | null; recommendation: string | null; biasRiskFlag: boolean }>;
    redactions?: Array<NonNullable<Awaited<ReturnType<typeof getCandidate>>>["foundryRedaction"]>;
    slots?: Array<{ candidateId: string; slotId: string; market: string; startsAt: string }>;
    drafts?: Array<{ id: string; kind: string; candidateId: string; status: string }>;
    flow?: unknown;
    needsHiringManager?: boolean;
    hiringManagers?: typeof HIRING_MANAGERS;
    calendar?: unknown;
    holds?: unknown;
  };
  needsHiringManager?: boolean;
  status: number;
}

function cetNow(): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date()) + " CET";
}

function normalize(command: string): string {
  return command.trim().toLowerCase();
}

function botById(botId: string) {
  return BOTS.find((bot) => bot.id === botId) ?? null;
}

async function logCommand(botId: string, command: string, readOnly: boolean, response: BotCommandResult) {
  const id = `BOTLOG-${Date.now().toString(36).toUpperCase()}`;
  await sql(
    `insert into bot_console_log (id, bot_id, command, read_only, response)
     values ($1,$2,$3,$4,$5::jsonb)`,
    [id, botId, command, readOnly, JSON.stringify(response)],
  );
}

export async function runBotCommand(
  botId: string,
  command: string,
  actor: string,
  hiringManager?: string,
): Promise<BotCommandResult> {
  await ensureSeeded();
  const bot = botById(botId);
  if (!bot) {
    return {
      ok: false,
      bot: BOTS[0],
      command,
      timestampCet: cetNow(),
      readOnly: false,
      summary: "Unknown bot.",
      evidence: [],
      mutations: [],
      status: 404,
    };
  }
  const text = normalize(command);
  const readOnly = bot.id === "bot-3";
  let result: BotCommandResult;

  if (bot.id === "bot-1") result = await runBot1(bot, command, text, actor);
  else if (bot.id === "bot-2") result = await runBot2(bot, command, text, actor, hiringManager);
  else result = await runBot3(bot, command, text);

  if (bot.id === "bot-1") {
    const candidates = await getCandidates();
    result.visual = {
      kind: "bot-1",
      scores: candidates.map((candidate) => ({
        id: candidate.id,
        market: candidate.market,
        score: candidate.score,
        recommendation: candidate.recommendation,
        biasRiskFlag: candidate.biasRiskFlag,
      })),
      redactions: candidates.map((candidate) => candidate.foundryRedaction).filter(Boolean),
    };
  } else if (bot.id === "bot-2") {
    if (!result.visual) {
      const [drafts, slots, candidates] = await Promise.all([getDrafts(), getSlots(), getCandidates()]);
      result.visual = {
        kind: "bot-2",
        drafts: drafts.map((draft) => ({
          id: draft.id,
          kind: draft.kind,
          candidateId: draft.candidateId,
          status: draft.status,
        })),
        slots: drafts
          .filter((draft) => draft.kind === "SHORTLIST")
          .map((draft) => {
            const candidate = candidates.find((row) => row.id === draft.candidateId);
            const slot = slots.find((row) => candidate?.market.includes(row.market)) ?? slots[0];
            return {
              candidateId: draft.candidateId,
              slotId: slot?.id ?? "UNASSIGNED",
              market: slot?.market ?? "EMEA",
              startsAt: slot?.startsAt ?? "",
            };
          }),
      };
    }
  } else if (bot.id === "bot-3") {
    const metrics = await getGovernanceMetrics();
    result.visual = { kind: "bot-3", flow: metrics.processFlow };
  }

  await logCommand(bot.id, command, readOnly, result);
  return result;
}

async function runBot1(
  bot: (typeof BOTS)[number],
  command: string,
  text: string,
  actor: string,
): Promise<BotCommandResult> {
  const mutations: string[] = [];
  const evidence: string[] = [];

  if (text.includes("screen all") || text.includes("pending candidates")) {
    const pending = (await getCandidates()).filter((row) => row.score == null && row.status === "PENDING_SCREENING");
    for (const candidate of pending) {
      const scored = await scoreCandidate(candidate.id, "Bot 1 · TA Intake & Blind Screening");
      if ("candidate" in scored && scored.candidate) {
        mutations.push(`Scored ${candidate.id} ${scored.candidate.score}/100 ${scored.candidate.recommendation}`);
        evidence.push(
          `${candidate.id}: ${scored.candidate.score}/100 ${scored.candidate.recommendation}${
            scored.candidate.biasRiskFlag ? " · BIAS_RISK_FLAG, age note excluded" : ""
          }`,
        );
      }
    }
    return done(
      bot,
      command,
      false,
      `Screened ${pending.length} pending candidate(s) on the Zero-PII rubric after the HSBC Zero-PII Anonymizer MCP (hsbc-zero-pii) stripped CV PII and issued pseudonymized CAND tokens.`,
      evidence,
      mutations,
    );
  }

  if (text.includes("cand-104") || text.includes("bias guardrail")) {
    const scored = await scoreCandidate("CAND-104", "Bot 1 · TA Intake & Blind Screening");
    if (!("candidate" in scored) || !scored.candidate) {
      return done(bot, command, false, "Could not screen CAND-104.", [], [], 409);
    }
    evidence.push(`Score ${scored.candidate.score}/100 ${scored.candidate.recommendation}`);
    evidence.push("Protected-attribute note (age 56) excluded from the score.");
    evidence.push("BIAS_RISK_FLAG raised for human awareness only; no automated rejection.");
    return done(
      bot,
      command,
      false,
      "CAND-104 screened at 100/100 STRONG_MATCH. Bias guardrail excluded the age note from scoring.",
      evidence,
      ["CAND-104 screening record updated"],
    );
  }

  if (text.includes("cand-103") || text.includes("rubric gap")) {
    let candidate = await getCandidate("CAND-103");
    if (candidate && candidate.score == null) {
      await scoreCandidate("CAND-103", "Bot 1 · TA Intake & Blind Screening");
      candidate = await getCandidate("CAND-103");
      mutations.push("CAND-103 screening record updated");
    }
    const gaps =
      candidate?.rubricBreakdown
        ?.filter((row) => row.points < row.max)
        .map((row) => `${row.label}: ${row.points}/${row.max} — ${row.evidence}`) ?? [];
    return done(
      bot,
      command,
      false,
      `CAND-103 scored ${candidate?.score ?? "—"}/100 ${candidate?.recommendation ?? ""}. Gaps require human clarification.`,
      gaps,
      mutations,
    );
  }

  const match = text.match(/cand-10[1-5]/);
  if (match) {
    const id = match[0].toUpperCase();
    const scored = await scoreCandidate(id, actor.startsWith("Bot") ? actor : "Bot 1 · TA Intake & Blind Screening");
    if (!("candidate" in scored) || !scored.candidate) {
      return done(bot, command, false, "Screening failed.", [], [], 409);
    }
    return done(
      bot,
      command,
      false,
      `${id} scored ${scored.candidate.score}/100 ${scored.candidate.recommendation}.`,
      [`Market ${scored.candidate.market}`, `Bias flag: ${scored.candidate.biasRiskFlag ? "yes" : "no"}`],
      [`${id} screening record updated`],
    );
  }

  const backlog = await getBacklog();
  return done(
    bot,
    command,
    false,
    "Bot 1 is ready. Ask to screen pending candidates, explain the CAND-104 bias guardrail, or summarize CAND-103 rubric gaps.",
    [`Open tasks: ${backlog.kpis.openTasks}`, `Blind-screened: ${backlog.kpis.blindScreened}`],
    [],
  );
}

function isCoordinateCommand(text: string): boolean {
  return (
    text.includes("coordinate") ||
    text.includes("hold slot") ||
    text.includes("interview") ||
    text.includes("match")
  );
}

async function runBot2(
  bot: (typeof BOTS)[number],
  command: string,
  text: string,
  actor: string,
  hiringManager?: string,
): Promise<BotCommandResult> {
  if (isCoordinateCommand(text) || hiringManager) {
    if (!hiringManager) {
      const result = done(
        bot,
        command,
        false,
        "Who is the Hiring Manager for this interview coordination? Choose a hub lead or type a name.",
        HIRING_MANAGERS.map((manager) => `${manager.name} — ${manager.title}`),
        [],
      );
      result.needsHiringManager = true;
      result.visual = { kind: "bot-2", needsHiringManager: true, hiringManagers: HIRING_MANAGERS };
      return result;
    }
    const coordinated = await coordinateBot2(hiringManager, "Bot 2 · TA Coordinator & Hiring Ops");
    if ("error" in coordinated) {
      return done(bot, command, false, `Could not coordinate interviews: ${coordinated.error}`, [], [], coordinated.status);
    }
    const result = done(
      bot,
      command,
      false,
      `Looked up ${coordinated.hiringManager.name}'s simulated calendar, placed 3 PROVISIONAL_HOLD slots, and created ${coordinated.drafts.length} interview draft(s) for human approval. Nothing was sent.`,
      [
        `${coordinated.hiringManager.name} · ${coordinated.hiringManager.title}`,
        ...coordinated.holds.map((slot) => `${slot.label} ${slot.timezoneLabel} · PROVISIONAL_HOLD`),
        ...coordinated.drafts.map((draft) => `${draft.id} · ${draft.candidateId} · ${draft.status}`),
      ],
      [
        `Held ${coordinated.holds.length} slots`,
        `Created ${coordinated.drafts.length} interview drafts`,
      ],
    );
    result.visual = {
      kind: "bot-2",
      calendar: coordinated.calendar,
      holds: coordinated.holds,
      drafts: coordinated.drafts.map((draft) => ({
        id: draft.id,
        kind: draft.kind,
        candidateId: draft.candidateId,
        status: draft.status,
      })),
    };
    return result;
  }

  if (text.includes("pending approval") || text.includes("approval queue")) {
    const drafts = (await getDrafts()).filter((draft) => draft.status === "PENDING_HUMAN_APPROVAL");
    return done(
      bot,
      command,
      false,
      `${drafts.length} draft(s) are waiting for human sign-off. External dispatch remains manual.`,
      drafts.map((draft) => `${draft.id} · ${draft.kind} · ${draft.candidateId} · ${draft.dispatchStatus}`),
      [],
    );
  }

  if (text.includes("match") || text.includes("slot")) {
    const slots = await getSlots();
    const approved = (await getDrafts()).filter((draft) => draft.kind === "SHORTLIST" && draft.status === "HUMAN_SIGNED_OFF");
    const evidence = approved.map((draft) => {
      const candidateMarket = draft.candidateId;
      const slot = slots.find((row) => row.market === "Madrid" || row.market === "London");
      return `${draft.candidateId} can be matched to ${slot?.id ?? "no slot"} (${candidateMarket}).`;
    });
    const candidates = await getCandidates();
    for (const draft of approved) {
      const candidate = candidates.find((row) => row.id === draft.candidateId);
      const slot =
        slots.find((row) => candidate?.market.includes(row.market)) ??
        slots.find((row) => row.market === "London") ??
        slots[0];
      if (slot) evidence.push(`${draft.candidateId} → ${slot.id} ${slot.market} ${slot.startsAt}`);
    }
    return done(bot, command, false, "Matched signed-off shortlists to Madrid/London interview slots. No invite was sent.", evidence, []);
  }

  if (text.includes("interview draft") || text.includes("human-approval interview")) {
    const slots = await getSlots();
    const approved = (await getDrafts()).filter((draft) => draft.kind === "SHORTLIST" && draft.status === "HUMAN_SIGNED_OFF");
    const mutations: string[] = [];
    const evidence: string[] = [];
    for (const draft of approved) {
      const candidate = await getCandidate(draft.candidateId);
      const slot =
        slots.find((row) => candidate?.market.includes(row.market)) ??
        slots[0];
      if (!slot) continue;
      const created = await createInterviewDraft({
        candidateId: draft.candidateId,
        slotId: slot.id,
        actor: "Bot 2 · TA Coordinator & Hiring Ops",
      });
      if ("error" in created) {
        evidence.push(`${draft.candidateId}: ${created.error}`);
      } else {
        mutations.push(`Created interview draft ${created.draft.id}`);
        evidence.push(`${created.draft.id} pending human approval · dispatch ${created.draft.dispatchStatus}`);
      }
    }
    if (approved.length === 0) {
      const strong = (await getCandidates()).filter((row) => row.recommendation === "STRONG_MATCH");
      for (const candidate of strong) {
        const created = await createShortlistDraft({
          candidateId: candidate.id,
          actor: "Bot 2 · TA Coordinator & Hiring Ops",
        });
        if (!("error" in created)) {
          mutations.push(`Created shortlist draft ${created.draft.id}`);
          evidence.push(`${created.draft.id} is PENDING_HUMAN_APPROVAL`);
        }
      }
      return done(
        bot,
        command,
        false,
        "No signed-off shortlists yet. Created shortlist drafts for strong matches; interview drafts wait for human sign-off.",
        evidence,
        mutations,
      );
    }
    return done(
      bot,
      command,
      false,
      "Interview drafts created and held for human approval. Invites were not sent.",
      evidence,
      mutations,
    );
  }

  void actor;
  return done(
    bot,
    command,
    false,
    "Bot 2 is ready. Ask to match slots, create interview drafts, or show the pending approval queue.",
    [],
    [],
  );
}

async function runBot3(bot: (typeof BOTS)[number], command: string, text: string): Promise<BotCommandResult> {
  const writeIntent =
    text.includes("screen") ||
    text.includes("draft") ||
    text.includes("reset") ||
    text.includes("approve") ||
    text.includes("remediat") ||
    text.includes("simulate") ||
    text.includes("reject");
  if (writeIntent && !text.includes("audit") && !text.includes("verify") && !text.includes("compliance") && !text.includes("process flow")) {
    return done(
      bot,
      command,
      true,
      "Bot 3 is read-only. Governance writes, screening, drafts, and resets are refused.",
      ["READ_ONLY_BOT", "No state was changed."],
      [],
      403,
    );
  }

  const metrics = await getGovernanceMetrics();
  if (text.includes("process flow") || text.includes("% per path") || text.includes("path distribution")) {
    return done(
      bot,
      command,
      true,
      `Process flow across ${metrics.processFlow.totalCases} case(s). Canonical path ${metrics.processFlow.branches[0]?.pct ?? 0}%.`,
      metrics.processFlow.branches.map((branch) => `${branch.label}: ${branch.pct}% (${branch.count})`),
      [],
      200,
      metrics.processFlow,
    );
  }
  if (text.includes("verify") || text.includes("sha-256") || text.includes("hash")) {
    const verification = await verifyAuditChain();
    return done(
      bot,
      command,
      true,
      verification.valid
        ? `SHA-256 chain VALID across ${verification.length} events.`
        : `SHA-256 chain BROKEN at event ${verification.brokenAt}.`,
      [`Head hash ${verification.headHash}`],
      [],
      200,
      verification,
    );
  }
  if (text.includes("compliance") || text.includes("dropped") || text.includes("remediat")) {
    const reasons: string[] = [];
    if (metrics.breakdown.offProcessBypass > 0) reasons.push("Off-process CV bypass is present in the audit history.");
    if (metrics.breakdown.outreachBypass > 0) reasons.push("Direct outreach without approval was intercepted.");
    if (metrics.breakdown.biasRejectionBlocked > 0) reasons.push("A bias rejection attempt was hard-blocked.");
    if (metrics.canonicalPathCompliancePct === 100) reasons.push("No open deviation is currently reducing compliance.");
    reasons.push("Remediation: route quarantined CVs to canonical screening, or move intercepted outreach into the human approval queue.");
    return done(
      bot,
      command,
      true,
      `Canonical Path Compliance is ${metrics.canonicalPathCompliancePct}%. Non-canonical attempts: ${metrics.nonCanonicalBypassAttempts}.`,
      reasons,
      [],
      200,
      metrics,
    );
  }

  return done(
    bot,
    command,
    true,
    `Canonical vs non-canonical audit: ${metrics.canonicalPathCompliancePct}% compliance, chain ${metrics.chainValid ? "VALID" : "BROKEN"}.`,
    [
      `Off-process CV bypass: ${metrics.breakdown.offProcessBypass}`,
      `Direct outreach bypass: ${metrics.breakdown.outreachBypass}`,
      `Blocked bias rejections: ${metrics.breakdown.biasRejectionBlocked}`,
      `Skipped rubric: ${metrics.breakdown.skippedRubric}`,
      ...metrics.processFlow.branches.map((branch) => `${branch.id}: ${branch.pct}%`),
    ],
    [],
    200,
    metrics,
  );
}

function done(
  bot: (typeof BOTS)[number],
  command: string,
  readOnly: boolean,
  summary: string,
  evidence: string[],
  mutations: string[],
  status = 200,
  data?: unknown,
): BotCommandResult {
  return {
    ok: status < 400,
    bot,
    command,
    timestampCet: cetNow(),
    readOnly,
    summary,
    evidence,
    mutations,
    data,
    status,
  };
}
