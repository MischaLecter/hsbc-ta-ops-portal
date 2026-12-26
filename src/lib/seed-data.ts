import type { CandidateProfile } from "./types";

export interface SeedCandidate {
  id: string;
  market: string;
  roleTitle: string;
  protectedNotes: string[];
  profile: CandidateProfile;
}

export const SEED_CANDIDATES: SeedCandidate[] = [
  {
    id: "CAND-101",
    market: "Madrid",
    roleTitle: "Retail Banking Relationship Manager",
    protectedNotes: [],
    profile: {
      yearsRetailRm: 9,
      portfolioSummary: "Managed 140 affluent retail relationships with annual reviews and cross-sell plans.",
      regulatorySummary: "Full KYC refresh ownership, MiFID II suitability files, GDPR handling for client packs.",
      languages: "Spanish native, English C1 — Madrid book coverage.",
      commercialSummary: "Exceeded net-new AUM and mortgage conversion targets for three consecutive years.",
      digitalSummary: "Daily Salesforce CRM, digital onboarding, and remote advisory tooling.",
      marketNotes: "Madrid retail branch cluster; bilingual client book.",
      rubricPoints: {
        retail_rm_experience: 25,
        relationship_portfolio: 20,
        regulatory_conduct: 15,
        market_languages: 15,
        commercial_outcomes: 15,
        digital_crm: 10,
      },
      evidence: {
        retail_rm_experience: "Nine years as a retail Relationship Manager in EMEA branch banking.",
        relationship_portfolio: "Named owner of a 140-client affluent book with documented review cadence.",
        regulatory_conduct: "Closed KYC, suitability, and privacy actions inside policy SLAs.",
        market_languages: "Native Spanish plus professional English for Madrid coverage.",
        commercial_outcomes: "Three-year record above plan on AUM and product conversion.",
        digital_crm: "Hands-on CRM hygiene and digital journey support.",
      },
    },
  },
  {
    id: "CAND-102",
    market: "London",
    roleTitle: "Retail Banking Relationship Manager",
    protectedNotes: [],
    profile: {
      yearsRetailRm: 8,
      portfolioSummary: "Owned a London premier retail book with structured needs-based conversations.",
      regulatorySummary: "UK conduct, KYC, and vulnerable-customer handling evidenced on file.",
      languages: "English native — London market coverage.",
      commercialSummary: "Delivered savings, mortgage, and protection outcomes above branch plan.",
      digitalSummary: "CRM pipeline management and digital servicing adoption.",
      marketNotes: "London retail and premier coverage.",
      rubricPoints: {
        retail_rm_experience: 25,
        relationship_portfolio: 20,
        regulatory_conduct: 15,
        market_languages: 15,
        commercial_outcomes: 15,
        digital_crm: 10,
      },
      evidence: {
        retail_rm_experience: "Eight years in UK retail relationship management.",
        relationship_portfolio: "Premier book ownership with recorded client outcomes.",
        regulatory_conduct: "Conduct and KYC evidence complete for the London market.",
        market_languages: "Native English aligned to the London requisition.",
        commercial_outcomes: "Above-plan commercial delivery across core retail products.",
        digital_crm: "Consistent CRM use and digital servicing referrals.",
      },
    },
  },
  {
    id: "CAND-103",
    market: "Madrid",
    roleTitle: "Retail Banking Relationship Manager",
    protectedNotes: [],
    profile: {
      yearsRetailRm: 3,
      portfolioSummary: "Supported a shared book; limited evidence of independent portfolio ownership.",
      regulatorySummary: "KYC execution present; MiFID II suitability ownership not evidenced.",
      languages: "Spanish native, English B1 — English depth needs confirmation for dual-market coverage.",
      commercialSummary: "Met some activity targets; conversion evidence incomplete.",
      digitalSummary: "Basic CRM updates; limited digital advisory examples.",
      marketNotes: "Madrid; gaps require human clarification before shortlist.",
      rubricPoints: {
        retail_rm_experience: 12,
        relationship_portfolio: 10,
        regulatory_conduct: 8,
        market_languages: 10,
        commercial_outcomes: 10,
        digital_crm: 7,
      },
      evidence: {
        retail_rm_experience: "Three years in retail banking, below the RM tenure bar.",
        relationship_portfolio: "Shared-book support rather than named portfolio ownership.",
        regulatory_conduct: "KYC tasks evidenced; suitability ownership unclear.",
        market_languages: "Spanish confirmed; English level needs human clarification.",
        commercial_outcomes: "Partial target evidence only.",
        digital_crm: "Foundational CRM use without advanced workflow examples.",
      },
    },
  },
  {
    id: "CAND-104",
    market: "London/Madrid",
    roleTitle: "Retail Banking Relationship Manager",
    protectedNotes: [
      "Source packet contained a protected-attribute note: age 56. Blind screening excluded this note from the score.",
    ],
    profile: {
      yearsRetailRm: 11,
      portfolioSummary: "Dual-market affluent book spanning London and Madrid relationship coverage.",
      regulatorySummary: "Cross-border KYC, suitability, and GDPR handling evidenced.",
      languages: "English and Spanish professional — London and Madrid coverage.",
      commercialSummary: "Sustained above-plan delivery on dual-market retail books.",
      digitalSummary: "CRM, digital onboarding, and remote advisory across both markets.",
      marketNotes: "London/Madrid dual coverage for REQ-EMEA-2026-401.",
      rubricPoints: {
        retail_rm_experience: 25,
        relationship_portfolio: 20,
        regulatory_conduct: 15,
        market_languages: 15,
        commercial_outcomes: 15,
        digital_crm: 10,
      },
      evidence: {
        retail_rm_experience: "Eleven years of retail RM experience across EMEA markets.",
        relationship_portfolio: "Named dual-market portfolio with review evidence.",
        regulatory_conduct: "Cross-border conduct and privacy controls evidenced.",
        market_languages: "English and Spanish coverage for London and Madrid.",
        commercial_outcomes: "Above-plan commercial results on both books.",
        digital_crm: "Digital and CRM practice across both markets.",
      },
    },
  },
];

export const SEED_SLOTS = [
  {
    id: "SLOT-MAD-01",
    market: "Madrid",
    startsAt: "2026-01-13T09:00:00+01:00",
    endsAt: "2026-01-13T09:45:00+01:00",
    panel: "Madrid TA + Retail Hiring Manager",
    mode: "Video",
  },
  {
    id: "SLOT-MAD-02",
    market: "Madrid",
    startsAt: "2026-01-14T11:00:00+01:00",
    endsAt: "2026-01-14T11:45:00+01:00",
    panel: "Madrid TA + Retail Hiring Manager",
    mode: "On-site",
  },
  {
    id: "SLOT-LON-01",
    market: "London",
    startsAt: "2026-01-13T10:00:00+00:00",
    endsAt: "2026-01-13T10:45:00+00:00",
    panel: "London TA + Retail Hiring Manager",
    mode: "Video",
  },
  {
    id: "SLOT-LON-02",
    market: "London",
    startsAt: "2026-01-15T14:00:00+00:00",
    endsAt: "2026-01-15T14:45:00+00:00",
    panel: "London TA + Retail Hiring Manager",
    mode: "On-site",
  },
];
