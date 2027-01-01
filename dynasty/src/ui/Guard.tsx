import { Component, type ReactNode } from 'react';
/** A broken screen must not look like a lost dynasty: say so and offer the way back to the last save. */
export class Guard extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  override render() {
    return this.state.broken ? <main className="mx-auto max-w-md px-4 py-16"><h1 className="head text-3xl">This screen broke</h1><p className="my-3 text-dim">Your last save is safe in this browser.</p><button className="min-h-11 rounded-md bg-[var(--team)] px-4 font-semibold text-[var(--team-ink)]" onClick={() => location.reload()}>Reload</button></main> : this.props.children;
  }
}
