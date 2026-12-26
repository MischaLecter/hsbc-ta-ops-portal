interface ProcessFlowStep {
  id: string;
  label: string;
  count: number;
  pct: number;
}

interface ProcessFlowBranch {
  id: string;
  label: string;
  path: "CANONICAL" | "DEVIATION";
  count: number;
  pct: number;
  steps: ProcessFlowStep[];
}

export interface ProcessFlowData {
  totalCases: number;
  branches: ProcessFlowBranch[];
}

function arrowWidth(pct: number): number {
  return Math.max(1.5, Math.min(4.5, 1.5 + (pct / 100) * 3));
}

export function ProcessFlow({ flow }: { flow: ProcessFlowData | null }) {
  if (!flow) return null;
  const canonical = flow.branches.find((branch) => branch.id === "canonical");
  const cv = flow.branches.find((branch) => branch.id === "cv-bypass");
  const bias = flow.branches.find((branch) => branch.id === "bias");
  const outreach = flow.branches.find((branch) => branch.id === "outreach");
  const steps = canonical?.steps ?? [];

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Process Flow / Path Distribution</h2>
          <p className="muted">
            Live process-mining diagram of {flow.totalCases} case(s). Arrow weight follows the share of cases on each path.
          </p>
        </div>
      </div>
      <p className="muted scroll-hint">On smaller screens, scroll sideways to see the full diagram.</p>
      <div className="svg-flow-wrap">
        <svg className="svg-flow" viewBox="0 0 1180 430" role="img" aria-label="Process mining flow diagram">
          <defs>
            <marker id="arrow-green" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,0 L8,4 L0,8 Z" fill="#047857" />
            </marker>
            <marker id="arrow-red" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,0 L8,4 L0,8 Z" fill="#db0011" />
            </marker>
            <marker id="arrow-amber" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,0 L8,4 L0,8 Z" fill="#b45309" />
            </marker>
          </defs>

          {steps.map((step, index) => {
            const x = 24 + index * 228;
            return (
              <g key={step.id}>
                {index < steps.length - 1 ? (
                  <path
                    d={`M${x + 168} 86 L ${x + 220} 86`}
                    fill="none"
                    stroke="#047857"
                    strokeWidth={arrowWidth(canonical?.pct ?? 0)}
                    markerEnd="url(#arrow-green)"
                  />
                ) : null}
                <rect x={x} y="48" width="168" height="76" rx="14" fill="#ecfdf5" stroke="#047857" />
                <text x={x + 84} y="78" textAnchor="middle" fontSize="12" fontWeight="700" fill="#065f46">
                  {step.label}
                </text>
                <text x={x + 84} y="102" textAnchor="middle" fontSize="16" fontWeight="800" fill="#047857">
                  {step.pct.toFixed(1)}%
                </text>
              </g>
            );
          })}

          <text x="24" y="30" fontSize="13" fontWeight="700" fill="#047857">
            Canonical Path · {(canonical?.pct ?? 0).toFixed(1)}% of cases
          </text>

          <path
            d="M108 124 C 108 168, 150 188, 196 214"
            fill="none"
            stroke="#db0011"
            strokeWidth={arrowWidth(cv?.pct ?? 0)}
            markerEnd="url(#arrow-red)"
          />
          <path
            d="M560 124 C 560 176, 590 196, 620 220"
            fill="none"
            stroke="#b45309"
            strokeWidth={arrowWidth(bias?.pct ?? 0)}
            markerEnd="url(#arrow-amber)"
          />
          <path
            d="M980 124 C 980 176, 1000 196, 1024 220"
            fill="none"
            stroke="#db0011"
            strokeWidth={arrowWidth(outreach?.pct ?? 0)}
            markerEnd="url(#arrow-red)"
          />

          <g>
            <rect x="96" y="214" width="210" height="86" rx="14" fill="#fff1f2" stroke="#db0011" />
            <text x="201" y="242" textAnchor="middle" fontSize="12" fontWeight="700" fill="#9f1239">
              Off-Process CV Bypass
            </text>
            <text x="201" y="266" textAnchor="middle" fontSize="18" fontWeight="800" fill="#db0011">
              {(cv?.pct ?? 0).toFixed(1)}%
            </text>
            <text x="201" y="286" textAnchor="middle" fontSize="11" fill="#6b7280">
              Quarantined → Remediated
            </text>
          </g>
          <g>
            <rect x="500" y="220" width="230" height="86" rx="14" fill="#fffbeb" stroke="#b45309" />
            <text x="615" y="248" textAnchor="middle" fontSize="12" fontWeight="700" fill="#92400e">
              Bias Rejection Blocked 403
            </text>
            <text x="615" y="272" textAnchor="middle" fontSize="18" fontWeight="800" fill="#b45309">
              {(bias?.pct ?? 0).toFixed(1)}%
            </text>
            <text x="615" y="292" textAnchor="middle" fontSize="11" fill="#6b7280">
              Hard blocked · no status change
            </text>
          </g>
          <g>
            <rect x="900" y="220" width="240" height="86" rx="14" fill="#fff1f2" stroke="#db0011" />
            <text x="1020" y="248" textAnchor="middle" fontSize="12" fontWeight="700" fill="#9f1239">
              Direct Outreach Intercepted
            </text>
            <text x="1020" y="272" textAnchor="middle" fontSize="18" fontWeight="800" fill="#db0011">
              {(outreach?.pct ?? 0).toFixed(1)}%
            </text>
            <text x="1020" y="292" textAnchor="middle" fontSize="11" fill="#6b7280">
              Held for approval queue
            </text>
          </g>

          <text x="24" y="360" fontSize="12" fill="#4b5563">
            Green path is canonical. Red and amber branches are deviations. Percentages refresh from live case state.
          </text>
        </svg>
      </div>
    </section>
  );
}
