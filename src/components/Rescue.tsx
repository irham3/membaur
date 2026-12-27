import { Component, type ErrorInfo, type ReactNode } from "react";
import { clearDraft } from "../lib/draft.ts";

const again = () => location.reload();
const afresh = () => {
  clearDraft();
  location.reload();
};

/** Shown in place of a blank page when the page itself fails. */
export class Rescue extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  override componentDidCatch(cause: Error, { componentStack }: ErrorInfo) {
    console.error(cause, componentStack);
  }

  override render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main className="rescue">
        <h1>This page stopped working</h1>
        <p>Reload to go on. If you had sent a deposit, connect the same wallet afterwards and press Check order. Do not pay again before that</p>
        <div className="actions">
          <button type="button" className="btn dark" onClick={again}>Reload</button>
          <button type="button" className="btn light" onClick={afresh}>Clear the form and reload</button>
        </div>
      </main>
    );
  }
}
