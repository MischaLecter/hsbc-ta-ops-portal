interface Redaction {
  candidateId: string;
  endpoint: string;
  simulated: true;
  latencyMs: number;
  redactionCount: number;
  rawInput: {
    fullName: string;
    email: string;
    phone: string;
    address: string;
    age?: string;
  };
  redactedOutput: Record<string, string>;
}

export function RedactionPanel({ redaction }: { redaction: Redaction | null | undefined }) {
  if (!redaction) {
    return (
      <div className="redact-empty">
        Azure AI Foundry redaction runs automatically before scoring. Simulated packet is sealed after Bot 1 screens this
        candidate.
      </div>
    );
  }
  const rawRows = [
    ["Full Name", redaction.rawInput.fullName],
    ["Email", redaction.rawInput.email],
    ["Phone", redaction.rawInput.phone],
    ["Address", redaction.rawInput.address],
    ...(redaction.rawInput.age ? [["Age", redaction.rawInput.age]] : []),
  ];
  return (
    <div className="redact-panel">
      <div className="redact-col raw">
        <div className="redact-label">{redaction.candidateId} · Raw simulated CV input</div>
        {rawRows.map(([label, value]) => (
          <div className="redact-row" key={label}>
            <span>{label}</span>
            <s>{value}</s>
          </div>
        ))}
      </div>
      <div className="redact-col clean">
        <div className="redact-label">
          {redaction.candidateId} · Azure AI Foundry Zero-PII output <span className="pill info">Simulated</span>
        </div>
        {Object.entries(redaction.redactedOutput).map(([key, value]) => (
          <div className="redact-row" key={key}>
            <span>{key}</span>
            <code>{value}</code>
          </div>
        ))}
        <div className="foundry-meta">
          <span className="pill info">Simulated</span>
          <span>{redaction.latencyMs} ms</span>
          <span>{redaction.redactionCount} redactions</span>
        </div>
        <div className="muted endpoint">{redaction.endpoint}</div>
      </div>
    </div>
  );
}
