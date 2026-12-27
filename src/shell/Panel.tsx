import { Component, type ReactNode } from 'react';
import { usePresence } from '@/app/hooks';
import { useSystem } from '@/app/systemStore';
import type { PanelId } from '@/app/systemTypes';
import { useFocusTrap } from '@/components/ui';

/** Shared frame for every shell flyout: glass surface, focus handling, entrance and exit. */
export function Panel({ id, label, className, children }: { id: PanelId; label: string; className: string; children: () => ReactNode }) {
  const state = usePresence(useSystem((s) => s.panel === id));
  return state && <Surface label={label} className={className} closing={state === 'closing'}><PanelBoundary label={label}>{children()}</PanelBoundary></Surface>;
}
function Surface({ label, className, closing, children }: { label: string; className: string; closing: boolean; children: ReactNode }) {
  const ref = useFocusTrap(!closing);
  return <div ref={ref} className={`panel glass ${className}`} role="dialog" aria-label={label} tabIndex={-1} data-panel data-closing={closing || undefined} inert={closing}>{children}</div>;
}

/** A fault inside one flyout must never take the desktop down with it. */
class PanelBoundary extends Component<{ label: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <div className="empty" role="alert"><strong>{this.props.label} stopped working</strong><p>Close this panel and open it again to restart it.</p></div> : this.props.children; }
}
