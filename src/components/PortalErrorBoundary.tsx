"use client";

import { Component, type ReactNode } from "react";

export class PortalErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    try {
      window.localStorage.setItem("hsbc-ta-ops-force-offline", "1");
    } catch {
      // Ignore storage failures and keep the fallback screen usable.
    }
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="main">
        <section className="panel">
          <h2>Offline mode · local data</h2>
          <p>The live service is temporarily unavailable. Reload to continue the demo from local seed data.</p>
          <button className="btn primary" onClick={() => window.location.reload()}>
            Continue in offline mode
          </button>
        </section>
      </main>
    );
  }
}
