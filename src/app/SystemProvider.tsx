import { type ReactNode, useLayoutEffect, useState } from 'react';
import { showNotification, startTimerService } from './actions';
import { setState, useSystem } from './systemStore';
import { installShortcuts } from './shortcuts';
import { startPersistence } from '@/services/persistence';

const BOOT_FLAG = 'aether.booted';

/** Loads saved state, starts background services and decides which phase to begin in. */
export function SystemProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const { issue, stop } = startPersistence();
    let seen = false;
    try { seen = sessionStorage.getItem(BOOT_FLAG) === '1'; sessionStorage.setItem(BOOT_FLAG, '1'); } catch { /* private mode */ }
    // A refresh within the same tab skips the boot screen entirely.
    setState({ phase: seen ? (useSystem.getState().settings.lockOnStart ? 'lock' : 'desktop') : 'boot' });
    if (issue) showNotification({ title: issue === 'corrupt' ? 'Saved desktop couldn’t be read' : 'Saved by a newer version', body: 'Started with defaults. The old data was set aside in browser storage.', source: 'system' });
    const stops = [stop, startTimerService(), installShortcuts()];
    setReady(true);
    return () => stops.forEach((f) => f());
  }, []);
  return ready ? children : null;
}
