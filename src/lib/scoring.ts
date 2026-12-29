import { RUBRIC_WEIGHTS } from "./constants";
import type { CandidateProfile, RubricCriterion } from "./types";

export function scoreProfile(profile: CandidateProfile): {
  score: number;
  recommendation: "STRONG_MATCH" | "NEEDS_HUMAN_CLARIFICATION";
  breakdown: RubricCriterion[];
} {
  const breakdown: RubricCriterion[] = RUBRIC_WEIGHTS.map((criterion) => {
    const raw = Number(profile.rubricPoints[criterion.id] ?? 0);
    const points = Math.max(0, Math.min(criterion.max, Math.round(raw)));
    return {
      id: criterion.id,
      label: criterion.label,
      max: criterion.max,
      evidence: profile.evidence[criterion.id] ?? "",
      points,
    };
  });
  const score = breakdown.reduce((sum, row) => sum + row.points, 0);
  const recommendation = score >= 85 ? "STRONG_MATCH" : "NEEDS_HUMAN_CLARIFICATION";
  return { score, recommendation, breakdown };
}
