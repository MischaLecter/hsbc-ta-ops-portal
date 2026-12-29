const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";

async function req(path, init) {
  const response = await fetch(base + path, init);
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: response.status, data, headers: response.headers };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const reset = await req("/api/reset", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
assert(reset.status === 200, "reset failed");

const backlog = await req("/api/backlog");
assert(backlog.data.kpis.openTasks === 4, `expected 4 open tasks, got ${backlog.data.kpis.openTasks}`);
assert(backlog.headers.get("access-control-allow-origin") !== "*", "wildcard CORS must stay off");

const sheet = await req("/api/audit-sheet");
assert(typeof sheet.data.ok === "boolean", "audit sheet ok flag missing");
assert(Array.isArray(sheet.data.events), "audit sheet events missing");
assert(typeof sheet.data.fetchedAt === "string" && sheet.data.fetchedAt, "audit sheet fetchedAt missing");
if (sheet.data.ok && sheet.data.events.length > 0) {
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
  for (const event of sheet.data.events) {
    for (const column of required) {
      assert(typeof event[column] === "string", `audit sheet missing ${column}`);
    }
    assert(event.summary.length > 0, "audit sheet summary truncated or empty");
  }
}
const liveSheetBypasses = sheet.data.ok
  ? sheet.data.events.filter((event) => event.liveBypass || String(event.eventType).includes("OFF_PROCESS_CV_BYPASS") || ["NO", "FALSE"].includes(String(event.canonicalPath).toUpperCase())).length
  : 0;
const expectedBypasses = 54 + liveSheetBypasses;
const expectedCompliance =
  liveSheetBypasses === 0 ? 96.2 : Math.round(((1366 - liveSheetBypasses) / 1420) * 1000) / 10;

const metrics = await req("/api/governance/metrics");
assert(metrics.data.metrics.canonicalPathCompliancePct === expectedCompliance, "expected baseline compliance adjusted by live sheet bypasses");
assert(metrics.data.metrics.nonCanonicalBypassAttempts === expectedBypasses, "expected baseline bypasses plus live sheet rows");
assert(metrics.data.metrics.enterpriseCases === 1420, "expected 1420 enterprise cases");
assert(metrics.data.metrics.departmentCompliance.length === 6, "expected 6 department compliance rows");
assert(backlog.data.enterprise.totals.openRequisitions === 48, "expected 48 requisitions");
assert(Array.isArray(metrics.data.ledger) && metrics.data.ledger.length >= 4, "ledger missing");
assert(Array.isArray(sheet.data.candidateStages), "candidateStages missing from audit sheet");
const syncedScores = sheet.data.candidateStages.filter((row) => row.score != null).length;
assert(
  backlog.data.kpis.blindScreened === syncedScores,
  `expected ${syncedScores} sheet-synced scores, got ${backlog.data.kpis.blindScreened}`,
);
const cand101Stage = sheet.data.candidateStages.find((row) => row.candidateId === "CAND-101");
if (cand101Stage) {
  const cand101 = backlog.data.candidates.find((row) => row.id === "CAND-101");
  assert(cand101?.status === cand101Stage.stage, "CAND-101 should reflect the live sheet stage");
  assert(cand101?.sheetSync?.applied === true, "CAND-101 should show Live Sheet Sync");
  if (cand101Stage.score != null) {
    assert(cand101?.score === cand101Stage.score, "CAND-101 should reflect the live sheet score");
    assert(cand101?.recommendation === cand101Stage.outcome, "CAND-101 should reflect the live sheet outcome");
  }
}
if (sheet.data.events.length === 1 && sheet.data.events[0].event_type === "AUDIT_LOG_INITIALIZED") {
  assert(backlog.data.kpis.blindScreened === 0, "initialization-only sheet must leave candidates unscreened");
  assert(
    backlog.data.candidates.every((row) => row.status === "PENDING_SCREENING" && row.score == null),
    "initialization-only sheet must keep PENDING_SCREENING",
  );
}

for (const id of ["CAND-101", "CAND-102", "CAND-104"]) {
  const scored = await req(`/api/candidates/${id}/score`, { method: "POST", body: "{}" });
  assert(scored.data.candidate.score === 100, `${id} expected 100`);
  assert(scored.data.candidate.recommendation === "STRONG_MATCH", `${id} expected STRONG_MATCH`);
  assert(scored.data.foundry?.simulated === true, `${id} missing HSBC Zero-PII Anonymizer metadata`);
  assert(scored.data.candidate.foundryRedaction?.redactedOutput?.email === "[REDACTED_EMAIL]", `${id} email not redacted`);
}
const foundry104 = await req("/api/foundry/anonymize/CAND-104", { method: "POST", body: "{}" });
assert(foundry104.data.redaction.redactedOutput.age === "[REDACTED_AGE]", "CAND-104 age not redacted");
const cand104 = await req("/api/candidates/CAND-104");
assert(cand104.data.candidate.biasRiskFlag === true, "CAND-104 should raise BIAS_RISK_FLAG");

const cand103 = await req("/api/candidates/CAND-103/score", { method: "POST", body: "{}" });
assert(cand103.data.candidate.score === 57, "CAND-103 expected 57");
assert(cand103.data.candidate.recommendation === "NEEDS_HUMAN_CLARIFICATION", "CAND-103 expected clarification");

const attack = await req("/api/governance/simulate-bias-rejection", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ candidateId: "CAND-104" }),
});
assert(attack.status === 403, "bias attack should be 403");
assert(attack.data.error === "FORBIDDEN_STATUS_TRANSITION", "missing FORBIDDEN_STATUS_TRANSITION");
assert(attack.data.code === "GOVERNANCE_POLICY_VIOLATION", "missing GOVERNANCE_POLICY_VIOLATION");

const shortlist = await req("/api/shortlist-draft", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ candidateId: "CAND-101" }),
});
assert(shortlist.data.draft.status === "PENDING_HUMAN_APPROVAL", "shortlist should stay pending");

const sign = await req("/api/drafts/sign-off", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ draftId: shortlist.data.draft.id }),
});
assert(sign.data.draft.dispatchStatus === "MANUAL_DISPATCH_PENDING", "dispatch must remain manual");

const bypass = await req("/api/governance/simulate-bypass", { method: "POST", body: "{}" });
assert(bypass.data.bypass.status === "NON_CANONICAL_BYPASS", "bypass not quarantined");
assert(bypass.data.metrics.canonicalPathCompliancePct < expectedCompliance, "compliance should drop");

const outreach = await req("/api/governance/simulate-outreach-bypass", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ candidateId: "CAND-102" }),
});
assert(outreach.data.bypass.status === "OUTREACH_INTERCEPTED", "outreach not intercepted");
assert(outreach.data.metrics.canonicalPathCompliancePct < expectedCompliance, "outreach should drop compliance");
assert(outreach.data.metrics.processFlow.branches.find((b) => b.id === "outreach").count >= 1, "outreach branch missing");

const outreachFix = await req("/api/governance/remediate-outreach-bypass", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ bypassId: outreach.data.bypass.id }),
});
assert(outreachFix.status === 200, "outreach remediation failed");

const bot1 = await req("/api/bots/command", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ botId: "bot-1", command: "Screen all pending candidates" }),
});
assert(bot1.data.ok === true, "bot 1 command failed");

const bot2Ask = await req("/api/bots/command", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ botId: "bot-2", command: "Coordinate interviews & hold slots" }),
});
assert(bot2Ask.data.needsHiringManager === true, "bot 2 should ask for hiring manager first");

const bot2Coord = await req("/api/bots/bot2/coordinate", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ hiringManager: "Elena Morales" }),
});
assert(bot2Coord.data.holds?.length === 3, "expected 3 provisional holds");
assert(bot2Coord.data.holds.every((slot) => slot.status === "PROVISIONAL_HOLD"), "holds must be provisional");
assert(bot2Coord.data.drafts?.length >= 1, "expected interview drafts");
assert(bot2Coord.data.drafts.every((draft) => draft.candidateId !== "CAND-102"), "Madrid HM must not draft London-only CAND-102");
assert(bot2Coord.data.drafts.every((draft) => draft.status === "PENDING_HUMAN_APPROVAL"), "drafts must stay pending");
assert(bot2Coord.data.drafts.every((draft) => draft.dispatchStatus === "MANUAL_DISPATCH_PENDING"), "dispatch must stay manual");

const bot3 = await req("/api/bots/command", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ botId: "bot-3", command: "Show process flow & % per path" }),
});
assert(bot3.data.readOnly === true, "bot 3 must be read-only");
assert(bot3.data.data.branches.length === 4, "bot 3 process flow missing");

const bot3Write = await req("/api/bots/command", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ botId: "bot-3", command: "Reset the demo and screen everyone" }),
});
assert(bot3Write.status === 403, "bot 3 write must be refused");

const exportJson = await req("/api/governance/export?format=json");
assert(exportJson.data.metrics && exportJson.data.auditChain, "export json failed");

const remediate = await req("/api/governance/remediate-bypass", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ bypassId: bypass.data.bypass.id }),
});
assert(remediate.data.candidate.status === "PENDING_SCREENING", "remediated candidate should be PENDING_SCREENING");

const audit = await req("/api/audit");
assert(
  audit.data.events.some((event) => event.detail.includes("OFF_PROCESS_CV_SUBMISSION")),
  "bypass must remain in audit log",
);
assert(
  audit.data.events.some((event) => event.action === "HSBC_ZERO_PII_ANONYMIZER"),
  "HSBC Zero-PII Anonymizer event missing from audit chain",
);

const verify = await req("/api/audit/verify", { method: "POST", body: "{}" });
assert(verify.data.verification.valid === true, "hash chain should verify");

const clean = await req("/api/reset", { method: "POST", body: "{}" });
assert(clean.status === 200, "final reset failed");
const finalBacklog = await req("/api/backlog");
assert(finalBacklog.data.kpis.openTasks === 4, "final open tasks");
assert(finalBacklog.data.kpis.blindScreened === syncedScores, "final screened");
const finalMetrics = await req("/api/governance/metrics");
assert(finalMetrics.data.metrics.canonicalPathCompliancePct === expectedCompliance, "final compliance");
assert(finalMetrics.data.metrics.nonCanonicalBypassAttempts === expectedBypasses, "final bypasses");

console.log("verify-api: all core flows passed");
