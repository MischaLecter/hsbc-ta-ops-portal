export const REQUISITION = {
  id: "REQ-EMEA-2026-401",
  title: "Retail Banking Relationship Manager — Madrid & London",
  q1Hires: 12,
  slaBusinessDays: 5,
  markets: ["Madrid", "London"],
};

export const BOTS = [
  {
    id: "bot-1",
    name: "TA Intake & Blind Screening",
    role: "Bot 1",
    access: "Read CVs, strip protected attributes, run deterministic rubric, write screening records",
  },
  {
    id: "bot-2",
    name: "TA Coordinator & Hiring Ops",
    role: "Bot 2",
    access: "Draft shortlists and interview invites; never dispatch without human sign-off",
  },
  {
    id: "bot-3",
    name: "TA Governance & Process Auditor",
    role: "Bot 3",
    access: "Read-only audit, compliance metrics, and hash-chain verification",
  },
] as const;

export const RUBRIC_WEIGHTS = [
  { id: "retail_rm_experience", label: "Retail banking RM experience", max: 25 },
  { id: "relationship_portfolio", label: "Relationship & portfolio management", max: 20 },
  { id: "regulatory_conduct", label: "Regulatory & conduct (KYC, MiFID II, GDPR)", max: 15 },
  { id: "market_languages", label: "Market languages", max: 15 },
  { id: "commercial_outcomes", label: "Commercial outcomes", max: 15 },
  { id: "digital_crm", label: "Digital & CRM tools", max: 10 },
] as const;

export const GENESIS_HASH = "0".repeat(64);

export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
  "Access-Control-Max-Age": "86400",
};
