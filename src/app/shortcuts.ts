import * as act from './actions';
import { getState, setState } from './systemStore';

export const SHORTCUTS: { keys: string; action: string; note?: string }[] = [
  { keys: 'Ctrl + K', action: 'Search' }, { keys: 'Alt + S', action: 'Open or close Start' },
  { keys: 'Ctrl + Shift + Space', action: 'Task View' }, { keys: 'Ctrl + Shift + A', action: 'Aether Assistant' },
  { keys: 'Ctrl + Alt + T', action: 'Terminal', note: 'Some systems reserve this. Use the taskbar instead.' },
  { keys: 'Alt + Tab', action: 'Switch windows', note: 'Usually taken by your real system. Ctrl + ` does the same.' },
  { keys: 'Ctrl + `', action: 'Switch windows; hold Ctrl and press ` to move on' },
  { keys: 'Ctrl + Alt + Arrow', action: 'Snap, maximise or minimise the active window' },
  { keys: 'Ctrl + Alt + PgUp / PgDn', action: 'Previous or next desktop' }, { keys: 'Alt + Shift + W', action: 'Close the active window' },
  { keys: 'Ctrl + Shift + N', action: 'New folder in File Explorer', note: 'Chrome and Edge keep this one. Alt + Shift + N always works.' },
  { keys: 'Ctrl + S', action: 'Save the active note or drawing' }, { keys: 'F2', action: 'Rename the selected file' },
  { keys: 'Delete', action: 'Move the selected file to the Recycle Bin' }, { keys: 'Esc', action: 'Close the open panel or menu' },
];

function startSwitcher(step: 1 | -1) {
  const s = getState();
  if (s.switcher) { const n = s.switcher.ids.length; setState({ switcher: { ...s.switcher, index: (s.switcher.index + step + n) % n } }); return; }
  const ids = s.windows.filter((w) => !w.closing && w.desktopId === s.activeDesktopId).sort((a, b) => b.zIndex - a.zIndex).map((w) => w.id);
  if (ids.length) setState({ switcher: { ids, index: ids.length > 1 ? (step === 1 ? 1 : ids.length - 1) : 0 }, panel: null, menu: null });
}
export function commitSwitcher(): void {
  const sw = getState().switcher;
  if (!sw) return;
  setState({ switcher: null });
  act.focusWindow(sw.ids[sw.index]);
}

/** Global bindings only. App-level keys (F2, Delete, Ctrl+S …) live with their apps. */
export function installShortcuts(): () => void {
  const down = (e: KeyboardEvent) => {
    const s = getState();
    if (s.phase !== 'desktop' || e.isComposing) return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    const hit = (f: () => void) => { e.preventDefault(); f(); };
    if (e.key === 'Escape') {
      if (s.menu) return hit(act.closeMenu);
      if (s.dialogs.length) return; // the dialog handles it
      if (s.switcher) return hit(() => setState({ switcher: null }));
      if (s.panel) return hit(act.closePanel);
      return;
    }
    if (s.dialogs.length) return;
    if (e.key === 'Tab' && e.altKey) return hit(() => startSwitcher(e.shiftKey ? -1 : 1));
    if (e.code === 'Backquote' && e.ctrlKey) return hit(() => startSwitcher(e.shiftKey ? -1 : 1));
    if (ctrl && !e.shiftKey && !e.altKey && k === 'k') return hit(() => act.togglePanel('search'));
    if (ctrl && e.shiftKey && e.code === 'Space') return hit(() => act.togglePanel('taskview'));
    if (ctrl && e.shiftKey && k === 'a') return hit(() => act.togglePanel('assistant'));
    if (e.altKey && !ctrl && !e.shiftKey && e.code === 'KeyS') return hit(() => act.togglePanel('start'));
    if (ctrl && e.altKey && e.code === 'KeyT') return hit(() => { act.openApp('terminal'); });
    if (ctrl && e.altKey && e.key === 'PageUp') return hit(() => act.cycleDesktop(-1));
    if (ctrl && e.altKey && e.key === 'PageDown') return hit(() => act.cycleDesktop(1));
    const id = s.activeWindowId, w = id ? act.findWindow(id) : undefined;
    if (!w) return;
    if (e.altKey && e.shiftKey && e.code === 'KeyW') return hit(() => act.closeWindow(w.id));
    if (ctrl && e.altKey) {
      if (e.key === 'ArrowLeft') return hit(() => act.snapWindow(w.id, { x: 0, y: 0, w: 0.5, h: 1 }));
      if (e.key === 'ArrowRight') return hit(() => act.snapWindow(w.id, { x: 0.5, y: 0, w: 0.5, h: 1 }));
      if (e.key === 'ArrowUp') return hit(() => { if (!w.isMaximized) act.toggleMaximize(w.id); });
      if (e.key === 'ArrowDown') return hit(() => (w.isMaximized || w.snap ? act.restoreWindow(w.id) : act.minimizeWindow(w.id)));
    }
  };
  const up = (e: KeyboardEvent) => { if (e.key === 'Alt' || e.key === 'Control') commitSwitcher(); };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
}
