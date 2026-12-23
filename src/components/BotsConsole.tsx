"use client";

import { useState } from "react";
import { ProcessFlow, type ProcessFlowData } from "./ProcessFlow";

const BOTS = [
  {
    id: "bot-1",
    name: "TA Intake & Blind Screening",
    prompts: [
      "Screen all pending candidates",
      "Screen CAND-104 & explain bias guardrail",
      "Summarize rubric gaps for CAND-103",
    ],
  },
  {
    id: "bot-2",
    name: "TA Coordinator & Hiring Ops",
    prompts: [
      "Match shortlisted candidates to Madrid/London slots",
      "Create human-approval interview drafts",
      "Show pending approval queue",
    ],
  },
  {
    id: "bot-3",
    name: "TA Governance & Process Auditor",
    prompts: [
      "Run full Canonical vs. Non-Canonical audit",
      "Explain why compliance dropped & how to remediate",
      "Verify SHA-256 chain integrity",
      "Show process flow & % per path",
    ],
  },
] as const;

interface BotReply {
  ok: boolean;
  summary: string;
  timestampCet: string;
  evidence: string[];
  mutations: string[];
  readOnly: boolean;
  data?: ProcessFlowData | unknown;
  status: number;
}

export function BotsConsole({ onMutated }: { onMutated: () => Promise<void> }) {
  const [botId, setBotId] = useState<(typeof BOTS)[number]["id"]>("bot-1");
  const [command, setCommand] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<BotReply | null>(null);
  const bot = BOTS.find((item) => item.id === botId)!;

  async function send(nextCommand: string) {
    const text = nextCommand.trim();
    if (!text) return;
    setBusy(true);
    try {
      const response = await fetch("/api/bots/command", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ botId, command: text }),
      });
      const data = (await response.json()) as BotReply;
      setReply({ ...data, status: response.status });
      await onMutated();
    } finally {
      setBusy(false);
    }
  }

  const flow =
    reply?.data && typeof reply.data === "object" && reply.data !== null && "branches" in reply.data
      ? (reply.data as ProcessFlowData)
      : null;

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
            className={`btn ${botId === item.id ? "primary" : ""}`}
            onClick={() => {
              setBotId(item.id);
              setReply(null);
            }}
          >
            {item.id === "bot-3" ? "Bot 3 · Read-only" : item.id.replace("bot-", "Bot ")} · {item.name}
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
          void send(command);
        }}
      >
        <input
          value={command}
          onChange={(event) => setCommand(event.target.value)}
          placeholder={`Ask ${bot.name}…`}
          aria-label="Bot command"
        />
        <button className="btn primary" disabled={busy} type="submit">
          Send
        </button>
      </form>
      {reply ? (
        <article className="bot-reply">
          <div className="row">
            <strong>{reply.summary}</strong>
            <span className="muted">{reply.timestampCet}</span>
            {reply.readOnly ? <span className="pill info">READ-ONLY</span> : null}
          </div>
          {reply.evidence.length > 0 ? (
            <ul>
              {reply.evidence.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : null}
          {reply.mutations.length > 0 ? (
            <p className="muted">State changes: {reply.mutations.join(" · ")}</p>
          ) : (
            <p className="muted">No write actions were applied.</p>
          )}
        </article>
      ) : null}
      {flow ? <ProcessFlow flow={flow} /> : null}
    </section>
  );
}
