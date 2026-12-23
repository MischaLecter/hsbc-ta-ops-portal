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

export function ProcessFlow({ flow }: { flow: ProcessFlowData | null }) {
  if (!flow) return null;
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Process Flow / Path Distribution</h2>
          <p className="muted">
            Live process-mining view of {flow.totalCases} case(s). Branch percentages update as screening, approvals, and
            deviations occur.
          </p>
        </div>
      </div>
      <div className="flow-grid">
        {flow.branches.map((branch) => (
          <article className={`flow-branch ${branch.path === "CANONICAL" ? "canonical" : "deviation"}`} key={branch.id}>
            <div className="flow-head">
              <strong>{branch.pct}%</strong>
              <span className={`pill ${branch.path === "CANONICAL" ? "ok" : "bad"}`}>{branch.path}</span>
            </div>
            <p>{branch.label}</p>
            <div className="bar">
              <span style={{ width: `${Math.min(branch.pct, 100)}%` }} />
            </div>
            <ol className="flow-steps">
              {branch.steps.map((step) => (
                <li key={step.id}>
                  <span>{step.label}</span>
                  <strong>
                    {step.pct}% · {step.count}
                  </strong>
                </li>
              ))}
            </ol>
          </article>
        ))}
      </div>
    </section>
  );
}
