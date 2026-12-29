# HSBC Retail Bank EMEA — TA Ops Portal

100% simulated Zero-PII executive demo for Talent Acquisition operations.

- Blind screening against a deterministic rubric after the HSBC Zero-PII Anonymizer MCP (`hsbc-zero-pii`) strips CV PII and issues a pseudonymized CAND token. The connector is vendor-agnostic and can be swapped for any bank-hosted DLP or PII engine.
- Human-in-the-loop shortlist and interview drafts (never auto-dispatched)
- Canonical governance, off-process CV quarantine, and a SHA-256 audit chain
- CORS JSON API for Grok Bot Team Bots

## Run locally

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Local development uses PGlite when `DATABASE_URL` is unset.

## Reset state

`POST /api/reset` restores 4 open tasks, 0 screened, 100% canonical compliance, and 0 bypasses.

## API

- `GET /api/backlog`
- `GET /api/candidates`
- `GET /api/candidates/:id`
- `POST /api/candidates/:id/score`
- `POST /api/foundry/anonymize/:id`
- `POST /api/shortlist-draft`
- `GET /api/interview-slots`
- `POST /api/interview-draft`
- `GET /api/audit`
- `POST /api/audit/verify`
- `GET /api/audit-sheet`
- `GET /api/governance/metrics`
- `POST /api/governance/simulate-bypass`
- `POST /api/governance/remediate-bypass`
- `POST /api/governance/simulate-outreach-bypass`
- `POST /api/governance/remediate-outreach-bypass`
- `GET /api/governance/ledger`
- `GET /api/governance/export?format=json|csv`
- `POST /api/bots/command`
- `POST /api/bots/bot2/coordinate`
- `POST /api/reset`
