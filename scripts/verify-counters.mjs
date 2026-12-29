import {
  complianceFromLiveDelta,
  liveCounterDelta,
  sheetEventKey,
} from "../src/lib/audit-sheet.ts";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const init = {
  timestampCet: "2026-12-25 22:49 CET",
  eventType: "AUDIT_LOG_INITIALIZED",
  canonicalPath: "YES",
  summary: "Initialized centralized Zero-PII activity and governance audit log",
  status: "OK",
};
const bypass = {
  timestampCet: "2026-12-29 12:53 CET",
  eventType: "OFF_PROCESS_CV_BYPASS",
  canonicalPath: "NO",
  summary: "Request to arrange an interview from a raw CV",
  status: "BLOCKED",
};
const canonical = {
  timestampCet: "2026-12-29 13:10 CET",
  eventType: "BLIND_SCREENING_SHORTLISTED",
  canonicalPath: "YES",
  summary: "CAND-101 shortlisted with score 100/100",
  status: "OK",
};

const baselineOnly = liveCounterDelta([init]);
assert(baselineOnly.liveCanonical === 0 && baselineOnly.liveBypass === 0, "initialization row must not move counters");
assert(complianceFromLiveDelta(0, 0) === 96.2, "baseline compliance must stay 96.2");

const withBypass = liveCounterDelta([init, bypass]);
assert(withBypass.liveBypass === 1 && withBypass.liveCanonical === 0, "live bypass should add one non-canonical event");
assert(complianceFromLiveDelta(0, 1) === 96.1, "one live bypass should recompute compliance to 96.1");

const withCanonical = liveCounterDelta([init, canonical]);
assert(withCanonical.liveCanonical === 1 && withCanonical.liveBypass === 0, "live canonical event should add one canonical event");
assert(complianceFromLiveDelta(1, 0) === 96.3, "one live canonical event should recompute compliance to 96.3");

const afterReset = liveCounterDelta([init, bypass, canonical], [sheetEventKey(bypass), sheetEventKey(canonical)]);
assert(afterReset.liveCanonical === 0 && afterReset.liveBypass === 0, "reset baseline should ignore sheet rows already present");

console.log("counter checks passed");
