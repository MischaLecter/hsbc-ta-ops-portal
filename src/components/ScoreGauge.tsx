export function ScoreGauge({ score, label }: { score: number | null; label?: string }) {
  const value = score ?? 0;
  const tone = score == null ? "#9ca3af" : score >= 85 ? "#047857" : "#b45309";
  const radius = 28;
  const circ = 2 * Math.PI * radius;
  const offset = circ - (Math.min(value, 100) / 100) * circ;
  return (
    <div className="gauge" aria-label={label ?? "Score gauge"}>
      <svg viewBox="0 0 72 72" width="72" height="72">
        <circle cx="36" cy="36" r={radius} fill="none" stroke="#e5e7eb" strokeWidth="8" />
        <circle
          cx="36"
          cy="36"
          r={radius}
          fill="none"
          stroke={tone}
          strokeWidth="8"
          strokeDasharray={circ}
          strokeDashoffset={score == null ? circ : offset}
          strokeLinecap="round"
          transform="rotate(-90 36 36)"
        />
        <text x="36" y="40" textAnchor="middle" fontSize="14" fontWeight="700" fill="#111827">
          {score == null ? "—" : score}
        </text>
      </svg>
      <span>{score == null ? "Unscored" : `${score}/100`}</span>
    </div>
  );
}
