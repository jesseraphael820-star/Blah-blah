import { Component, type ReactNode } from 'react';
import { closeWindow, reopenApp } from '@/app/actions';
import { Button } from '@/components/ui';

/** One broken app shows a recovery card; the rest of the desktop carries on. */
export class AppErrorBoundary extends Component<{ windowId: string; name: string; children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="empty" role="alert">
        <strong>{this.props.name} stopped working</strong>
        <p>Your other windows aren’t affected. Reopening usually fixes it.</p>
        <p className="muted selectable">{this.state.error.message}</p>
        <div className="row"><Button variant="primary" onClick={() => reopenApp(this.props.windowId)}>Reopen {this.props.name}</Button><Button onClick={() => closeWindow(this.props.windowId)}>Close</Button></div>
      </div>
    );
  }
}
