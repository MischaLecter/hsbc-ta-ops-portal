export const EMEA_HUBS = ["London", "Madrid", "Paris", "Frankfurt", "Zurich", "Dubai"] as const;

export const ENTERPRISE_TOTALS = {
  openRequisitions: 48,
  activeCandidates: 1420,
  q1Hires: "140+",
  departments: 6,
  hubs: 6,
  recruiterHoursLostPerQuarter: 1065,
  baselineCanonicalCases: 1366,
  baselineBypassCases: 54,
  baselineCompliancePct: 96.2,
};

export interface DepartmentVolume {
  id: string;
  name: string;
  openReqs: number;
  candidates: number;
  baselineBypasses: number;
  baselineCanonicalPct: number;
}

export const DEPARTMENTS: DepartmentVolume[] = [
  { id: "retail", name: "Retail Banking & Wealth", openReqs: 12, candidates: 384, baselineBypasses: 12, baselineCanonicalPct: 96.9 },
  { id: "commercial", name: "Commercial Banking", openReqs: 9, candidates: 276, baselineBypasses: 10, baselineCanonicalPct: 96.4 },
  { id: "risk", name: "Risk, Compliance & Financial Crime", openReqs: 8, candidates: 238, baselineBypasses: 11, baselineCanonicalPct: 95.4 },
  { id: "digital", name: "Digital, Data & Engineering", openReqs: 10, candidates: 312, baselineBypasses: 9, baselineCanonicalPct: 97.1 },
  { id: "operations", name: "Operations & Contact Centres", openReqs: 5, candidates: 128, baselineBypasses: 7, baselineCanonicalPct: 94.5 },
  { id: "gpb", name: "Global Private Banking", openReqs: 4, candidates: 82, baselineBypasses: 5, baselineCanonicalPct: 93.9 },
];

export interface EnterpriseRequisition {
  id: string;
  title: string;
  departmentId: string;
  department: string;
  hub: string;
  hiringManager: string;
  slaStatus: "ON_TRACK" | "AT_RISK" | "BREACHED";
  candidateCount: number;
  spotlight?: boolean;
}

export const ENTERPRISE_REQUISITIONS: EnterpriseRequisition[] = [
  { id: "REQ-EMEA-2026-401", title: "Retail Banking Relationship Manager — Madrid & London", departmentId: "retail", department: "Retail Banking & Wealth", hub: "Madrid", hiringManager: "Elena Morales", slaStatus: "ON_TRACK", candidateCount: 4, spotlight: true },
  { id: "REQ-EMEA-2026-418", title: "Premier Relationship Manager", departmentId: "retail", department: "Retail Banking & Wealth", hub: "London", hiringManager: "David Thornton", slaStatus: "AT_RISK", candidateCount: 46 },
  { id: "REQ-EMEA-2026-422", title: "Wealth Advisor", departmentId: "retail", department: "Retail Banking & Wealth", hub: "Zurich", hiringManager: "Simulated HM · Zurich Wealth", slaStatus: "ON_TRACK", candidateCount: 31 },
  { id: "REQ-EMEA-2026-431", title: "Commercial Credit Analyst", departmentId: "commercial", department: "Commercial Banking", hub: "Frankfurt", hiringManager: "Simulated HM · Frankfurt Commercial", slaStatus: "ON_TRACK", candidateCount: 38 },
  { id: "REQ-EMEA-2026-436", title: "Corporate Coverage Associate", departmentId: "commercial", department: "Commercial Banking", hub: "Dubai", hiringManager: "Simulated HM · Dubai Commercial", slaStatus: "AT_RISK", candidateCount: 29 },
  { id: "REQ-EMEA-2026-440", title: "Mid-Market Relationship Director", departmentId: "commercial", department: "Commercial Banking", hub: "Paris", hiringManager: "Simulated HM · Paris Commercial", slaStatus: "ON_TRACK", candidateCount: 34 },
  { id: "REQ-EMEA-2026-451", title: "Financial Crime Investigator", departmentId: "risk", department: "Risk, Compliance & Financial Crime", hub: "London", hiringManager: "Simulated HM · London FCC", slaStatus: "BREACHED", candidateCount: 41 },
  { id: "REQ-EMEA-2026-455", title: "Model Risk Validator", departmentId: "risk", department: "Risk, Compliance & Financial Crime", hub: "Frankfurt", hiringManager: "Simulated HM · Frankfurt Risk", slaStatus: "ON_TRACK", candidateCount: 27 },
  { id: "REQ-EMEA-2026-460", title: "Conduct & Compliance Advisory Manager", departmentId: "risk", department: "Risk, Compliance & Financial Crime", hub: "Madrid", hiringManager: "Simulated HM · Madrid Compliance", slaStatus: "AT_RISK", candidateCount: 22 },
  { id: "REQ-EMEA-2026-471", title: "Cloud Platform Engineer", departmentId: "digital", department: "Digital, Data & Engineering", hub: "London", hiringManager: "Simulated HM · London Digital", slaStatus: "ON_TRACK", candidateCount: 52 },
  { id: "REQ-EMEA-2026-476", title: "Data Product Owner", departmentId: "digital", department: "Digital, Data & Engineering", hub: "Paris", hiringManager: "Simulated HM · Paris Data", slaStatus: "ON_TRACK", candidateCount: 36 },
  { id: "REQ-EMEA-2026-481", title: "Cyber Defence Analyst", departmentId: "digital", department: "Digital, Data & Engineering", hub: "Dubai", hiringManager: "Simulated HM · Dubai Cyber", slaStatus: "AT_RISK", candidateCount: 33 },
  { id: "REQ-EMEA-2026-488", title: "Contact Centre Workforce Planner", departmentId: "operations", department: "Operations & Contact Centres", hub: "Madrid", hiringManager: "Simulated HM · Madrid Operations", slaStatus: "ON_TRACK", candidateCount: 24 },
  { id: "REQ-EMEA-2026-492", title: "Payments Operations Specialist", departmentId: "operations", department: "Operations & Contact Centres", hub: "Frankfurt", hiringManager: "Simulated HM · Frankfurt Ops", slaStatus: "AT_RISK", candidateCount: 19 },
  { id: "REQ-EMEA-2026-501", title: "Private Banking Advisor", departmentId: "gpb", department: "Global Private Banking", hub: "Zurich", hiringManager: "Simulated HM · Zurich GPB", slaStatus: "ON_TRACK", candidateCount: 18 },
  { id: "REQ-EMEA-2026-506", title: "UHNW Client Partner", departmentId: "gpb", department: "Global Private Banking", hub: "Dubai", hiringManager: "Simulated HM · Dubai GPB", slaStatus: "ON_TRACK", candidateCount: 14 },
  { id: "REQ-EMEA-2026-509", title: "Private Markets Associate", departmentId: "gpb", department: "Global Private Banking", hub: "London", hiringManager: "Simulated HM · London GPB", slaStatus: "AT_RISK", candidateCount: 16 },
  { id: "REQ-EMEA-2026-512", title: "Branch Operations Lead", departmentId: "operations", department: "Operations & Contact Centres", hub: "Paris", hiringManager: "Simulated HM · Paris Operations", slaStatus: "ON_TRACK", candidateCount: 21 },
];

export interface EnterpriseCandidateCard {
  id: string;
  requisitionId: string;
  departmentId: string;
  hub: string;
  roleTitle: string;
  status: string;
  score: number | null;
}

export const ENTERPRISE_CANDIDATES: EnterpriseCandidateCard[] = [
  { id: "CAND-101", requisitionId: "REQ-EMEA-2026-401", departmentId: "retail", hub: "Madrid", roleTitle: "Retail Banking Relationship Manager", status: "PENDING_SCREENING", score: null },
  { id: "CAND-102", requisitionId: "REQ-EMEA-2026-401", departmentId: "retail", hub: "London", roleTitle: "Retail Banking Relationship Manager", status: "PENDING_SCREENING", score: null },
  { id: "CAND-103", requisitionId: "REQ-EMEA-2026-401", departmentId: "retail", hub: "Madrid", roleTitle: "Retail Banking Relationship Manager", status: "PENDING_SCREENING", score: null },
  { id: "CAND-104", requisitionId: "REQ-EMEA-2026-401", departmentId: "retail", hub: "London", roleTitle: "Retail Banking Relationship Manager", status: "PENDING_SCREENING", score: null },
  ...ENTERPRISE_REQUISITIONS.filter((req) => !req.spotlight).flatMap((req, reqIndex) =>
    [0, 1, 2].map((offset) => ({
      id: `CAND-E${String(reqIndex + 1).padStart(2, "0")}${offset + 1}`,
      requisitionId: req.id,
      departmentId: req.departmentId,
      hub: req.hub,
      roleTitle: req.title,
      status: offset === 0 ? "PENDING_SCREENING" : offset === 1 ? "SCREENED" : "PENDING_HUMAN_APPROVAL",
      score: offset === 0 ? null : 78 + ((reqIndex + offset) % 18),
    })),
  ),
];

export function enterprisePortfolio() {
  return {
    totals: ENTERPRISE_TOTALS,
    hubs: EMEA_HUBS,
    departments: DEPARTMENTS,
    requisitions: ENTERPRISE_REQUISITIONS,
    candidates: ENTERPRISE_CANDIDATES,
  };
}
