"use client";

import { useState } from "react";
import { handleOfflineRequest } from "@/lib/offline-demo";
import { safeFetch } from "@/lib/safe-fetch";
import { ProcessFlow, type ProcessFlowData } from "./ProcessFlow";
import { RedactionPanel } from "./RedactionPanel";
import { ScoreGauge } from "./ScoreGauge";

const BOTS = [
  {
    id: "bot-1",
    name: "TA Intake & Blind Screening",
    badge: "B1",
    tone: "bot1",
    prompts: [
      "Screen all pending candidates",
      "Screen CAND-104 & explain bias guardrail",
      "Summarize rubric gaps for CAND-103",
    ],
  },
  {
    id: "bot-2",
    name: "TA Coordinator & Hiring Ops",
    badge: "B2",
    tone: "bot2",
    prompts: [
      "Coordinate interviews & hold slots",
      "Match shortlisted candidates to Madrid/London slots",
      "Create human-approval interview drafts",
      "Show pending approval queue",
    ],
  },
  {
    id: "bot-3",
    name: "TA Governance & Process Auditor",
    badge: "B3",
    tone: "bot3",
    prompts: [
      "Run full Canonical vs. Non-Canonical audit",
      "Explain why compliance dropped & how to remediate",
      "Verify SHA-256 chain integrity",
      "Show process flow & % per path",
    ],
  },
] as const;

interface Redaction {
  candidateId: string;
  endpoint: string;
  simulated: true;
  latencyMs: number;
  redactionCount: number;
  rawInput: { fullName: string; email: string; phone: string; address: string; age?: string };
  redactedOutput: Record<string, string>;
}

interface BotReply {
  ok: boolean;
  summary: string;
  timestampCet: string;
  evidence: string[];
  mutations: string[];
  readOnly: boolean;
  visual?: {
    kind: "bot-1" | "bot-2" | "bot-3";
    scores?: Array<{ id: string; market: string; score: number | null; recommendation: string | null; biasRiskFlag: boolean }>;
    redactions?: Array<Redaction | null>;
    slots?: Array<{ candidateId: string; slotId: string; market: string; startsAt: string }>;
    drafts?: Array<{ id: string; kind: string; candidateId: string; status: string }>;
    flow?: ProcessFlowData;
    needsHiringManager?: boolean;
    hiringManagers?: Array<{ id: string; name: string; title: string; hub: string; timezoneLabel: string }>;
    calendar?: Array<{ id: string; label: string; timezoneLabel: string; status: string }>;
    holds?: Array<{ id: string; label: string; timezoneLabel: string; status: string }>;
  };
  needsHiringManager?: boolean;
  status: number;
}

export function BotsConsole({ onMutated }: { onMutated: () => Promise<void> }) {
  const [botId, setBotId] = useState<(typeof BOTS)[number]["id"]>("bot-1");
  const [command, setCommand] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<BotReply | null>(null);
  const [awaitingManager, setAwaitingManager] = useState(false);
  const bot = BOTS.find((item) => item.id === botId)!;

  async function send(nextCommand: string, hiringManager?: string) {
    const text = nextCommand.trim();
    if (!text && !hiringManager) return;
    setBusy(true);
    try {
      if (hiringManager) {
        const live = await safeFetch<{
          ok: boolean;
          error?: string;
          hiringManager?: { name: string; title: string };
          calendar?: BotReply["visual"] extends { calendar?: infer C } ? C : never;
          holds?: BotReply["visual"] extends { holds?: infer H } ? H : never;
          drafts?: Array<{ id: string; kind: string; candidateId: string; status: string }>;
        }>("/api/bots/bot2/coordinate", {
          method: "POST",
          body: JSON.stringify({ hiringManager }),
        });
        const response = live.unavailable
          ? await handleOfflineRequest("/api/bots/bot2/coordinate", { method: "POST", body: JSON.stringify({ hiringManager }) })
          : { status: live.status, data: live.data };
        const data = response.data as {
          ok: boolean;
          error?: string;
          hiringManager?: { name: string; title: string };
          calendar?: BotReply["visual"] extends { calendar?: infer C } ? C : never;
          holds?: BotReply["visual"] extends { holds?: infer H } ? H : never;
          drafts?: Array<{ id: string; kind: string; candidateId: string; status: string }>;
        };
        setReply({
          ok: response.status >= 200 && response.status < 300,
          summary: response.status >= 200 && response.status < 300
            ? `Looked up ${data.hiringManager?.name}'s simulated calendar, placed 3 PROVISIONAL_HOLD slots, and created ${data.drafts?.length ?? 0} interview draft(s) for human approval. Nothing was sent.`
            : data.error ?? "Coordination failed",
          timestampCet: new Date().toLocaleString("en-GB", { timeZone: "Europe/Madrid" }) + " CET",
          evidence: [],
          mutations: response.status >= 200 && response.status < 300 ? ["Calendar holds sealed", "Interview drafts queued for human approval"] : [],
          readOnly: false,
          visual: {
            kind: "bot-2",
            calendar: data.calendar,
            holds: data.holds,
            drafts: data.drafts,
          },
          status: response.status,
        });
        setAwaitingManager(false);
        await onMutated();
        return;
      }
      const live = await safeFetch<BotReply>("/api/bots/command", {
        method: "POST",
        body: JSON.stringify({ botId, command: text }),
      });
      const response = live.unavailable
        ? await handleOfflineRequest("/api/bots/command", { method: "POST", body: JSON.stringify({ botId, command: text }) })
        : { status: live.status, data: live.data };
      const data = response.data as BotReply;
      setReply({ ...data, status: response.status });
      setAwaitingManager(Boolean(data.needsHiringManager || data.visual?.needsHiringManager));
      await onMutated();
    } catch {
      setReply({
        ok: false,
        summary: "The live API is temporarily unavailable. Offline mode is using local demo data.",
        timestampCet: new Date().toLocaleString("en-GB", { timeZone: "Europe/Madrid" }) + " CET",
        evidence: ["Offline mode · local data"],
        mutations: [],
        readOnly: true,
        status: 503,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel console">
      <div className="panel-head">
        <div>
          <h2>Team Bots Console</h2>
          <p className="muted">
            Live interaction with the three HSBC Team Bots. Commands call real backend endpoints and refresh backlog,
            approvals, and governance.
          </p>
        </div>
      </div>
      <div className="bot-switch">
        {BOTS.map((item) => (
          <button
            key={item.id}
            className={`bot-avatar-btn ${botId === item.id ? "active" : ""}`}
            onClick={() => {
              setBotId(item.id);
              setReply(null);
              setAwaitingManager(false);
            }}
          >
            <span className={`bot-avatar ${item.tone}`}>{item.badge}</span>
            <span>
              {item.id === "bot-3" ? "Bot 3 · Read-only" : item.id.replace("bot-", "Bot ")}
              <small>{item.name}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="row" style={{ margin: "12px 0" }}>
        {bot.prompts.map((prompt) => (
          <button key={prompt} className="btn" disabled={busy} onClick={() => send(prompt)}>
            {prompt}
          </button>
        ))}
      </div>
      <form
        className="console-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (awaitingManager) void send(command, command);
          else void send(command);
        }}
      >
        <input
          value={command}
          onChange={(event) => setCommand(event.target.value)}
          placeholder={awaitingManager ? "Type a Hiring Manager name…" : `Ask ${bot.name}…`}
          aria-label="Bot command"
        />
        <button className="btn primary" disabled={busy} type="submit">
          Send
        </button>
      </form>
      {reply ? (
        <article className="bot-reply visual">
          <div className="row">
            <span className={`bot-avatar ${bot.tone}`}>{bot.badge}</span>
            <strong>{reply.summary}</strong>
            <span className="muted">{reply.timestampCet}</span>
            {reply.readOnly ? <span className="pill info">READ-ONLY</span> : null}
          </div>
          {reply.visual?.kind === "bot-1" ? (
            <>
              <div className="score-strip">
                {(reply.visual.scores ?? []).map((row) => (
                  <div className="score-chip" key={row.id}>
                    <ScoreGauge score={row.score} />
                    <div>
                      <strong>{row.id}</strong>
                      <div className="hub-badge">{row.market}</div>
                      {row.recommendation ? <span className="pill ok">{row.recommendation}</span> : null}
                      {row.biasRiskFlag ? <span className="pill bad">BIAS_RISK_FLAG</span> : null}
                    </div>
                  </div>
                ))}
              </div>
              {(reply.visual.redactions ?? []).map((redaction) =>
                redaction ? <RedactionPanel key={redaction.candidateId} redaction={redaction} /> : null,
              )}
            </>
          ) : null}
          {reply.visual?.kind === "bot-2" && (reply.needsHiringManager || reply.visual.needsHiringManager) ? (
            <div className="hm-grid">
              {(reply.visual.hiringManagers ?? []).map((manager) => (
                <button
                  key={manager.id}
                  className="hm-card"
                  disabled={busy}
                  onClick={() => send(manager.name, manager.name)}
                >
                  <strong>{manager.name}</strong>
                  <span>{manager.title}</span>
                  <span className="hub-badge">{manager.hub}</span>
                </button>
              ))}
            </div>
          ) : null}
          {reply.visual?.kind === "bot-2" && reply.visual.calendar ? (
            <div className="calendar-card">
              <div className="redact-label">Simulated Hiring Manager calendar · busy vs free</div>
              <div className="calendar-grid">
                {reply.visual.calendar.map((slot) => (
                  <div className={`calendar-slot ${slot.status.toLowerCase()}`} key={slot.id}>
                    <strong>{slot.label}</strong>
                    <span>{slot.timezoneLabel}</span>
                    <span className={`pill ${slot.status === "BUSY" ? "bad" : slot.status === "PROVISIONAL_HOLD" ? "warn" : "ok"}`}>
                      {slot.status === "PROVISIONAL_HOLD" ? "PROVISIONAL_HOLD · Simulated" : slot.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          {reply.visual?.kind === "bot-2" && ((reply.visual.slots ?? []).length > 0 || (reply.visual.drafts ?? []).length > 0) ? (
            <div className="slot-grid" style={{ marginTop: 12 }}>
              {(reply.visual.drafts ?? []).length > 0 ? (
                <div className="redact-label" style={{ gridColumn: "1 / -1" }}>
                  Interview drafts · pending human approval
                </div>
              ) : null}
              {(reply.visual.slots ?? []).map((slot) => (
                <article className="slot-card" key={`${slot.candidateId}-${slot.slotId}`}>
                  <strong>{slot.candidateId}</strong>
                  <div className="hub-badge">{slot.market}</div>
                  <div>{slot.slotId}</div>
                  <div className="muted">{slot.startsAt}</div>
                </article>
              ))}
              {(reply.visual.drafts ?? []).map((draft) => (
                <article className="slot-card" key={draft.id}>
                  <strong>
                    {draft.kind} · {draft.candidateId}
                  </strong>
                  <span className="pill warn">{draft.status}</span>
                </article>
              ))}
            </div>
          ) : null}
          {reply.visual?.kind === "bot-3" && reply.visual.flow ? (
            <div className="mini-flow">
              {reply.visual.flow.branches.map((branch) => (
                <div className="mini-flow-row" key={branch.id}>
                  <span>{branch.path === "CANONICAL" ? "Canonical" : branch.steps[0]?.label ?? branch.id}</span>
                  <div className={`bar ${branch.path === "CANONICAL" ? "ok" : "bad"}`}>
                    <span style={{ width: `${Math.min(branch.pct, 100)}%` }} />
                  </div>
                  <strong>{branch.pct}%</strong>
                </div>
              ))}
            </div>
          ) : null}
          {reply.mutations.length > 0 ? (
            <p className="muted">State changes: {reply.mutations.join(" · ")}</p>
          ) : (
            <p className="muted">No write actions were applied.</p>
          )}
        </article>
      ) : null}
      {reply?.visual?.kind === "bot-3" && reply.visual.flow ? <ProcessFlow flow={reply.visual.flow} /> : null}
    </section>
  );
}
