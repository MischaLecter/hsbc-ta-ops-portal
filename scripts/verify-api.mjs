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
assert(backlog.data.kpis.blindScreened === 0, "expected 0 screened");
assert(backlog.headers.get("access-control-allow-origin") !== "*", "wildcard CORS must stay off");

const metrics = await req("/api/governance/metrics");
assert(metrics.data.metrics.canonicalPathCompliancePct === 100, "expected 100% compliance");
assert(metrics.data.metrics.nonCanonicalBypassAttempts === 0, "expected 0 bypasses");

for (const id of ["CAND-101", "CAND-102", "CAND-104"]) {
  const scored = await req(`/api/candidates/${id}/score`, { method: "POST", body: "{}" });
  assert(scored.data.candidate.score === 100, `${id} expected 100`);
  assert(scored.data.candidate.recommendation === "STRONG_MATCH", `${id} expected STRONG_MATCH`);
}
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
assert(bypass.data.metrics.canonicalPathCompliancePct < 100, "compliance should drop");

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

const verify = await req("/api/audit/verify", { method: "POST", body: "{}" });
assert(verify.data.verification.valid === true, "hash chain should verify");

const clean = await req("/api/reset", { method: "POST", body: "{}" });
assert(clean.status === 200, "final reset failed");
const finalBacklog = await req("/api/backlog");
assert(finalBacklog.data.kpis.openTasks === 4, "final open tasks");
assert(finalBacklog.data.kpis.blindScreened === 0, "final screened");
const finalMetrics = await req("/api/governance/metrics");
assert(finalMetrics.data.metrics.canonicalPathCompliancePct === 100, "final compliance");
assert(finalMetrics.data.metrics.nonCanonicalBypassAttempts === 0, "final bypasses");

console.log("verify-api: all core flows passed");
