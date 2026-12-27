import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import * as act from '@/app/actions';
import { useSystem } from '@/app/systemStore';
import type { VirtualDesktop, WindowState } from '@/app/systemTypes';
import { AppIcon } from '@/components/icons/AppIcons';
import { IconButton, useFocusTrap } from '@/components/ui';
import { InlineRename } from '@/components/ui/InlineRename';
import { resolveBounds, workArea } from '@/app/actions';
import { WALLPAPERS } from '@/services/wallpapers';
import { DesktopThumb } from './DesktopThumb';
import { windowMenu } from './windowMenu';

const DRAG = 'application/x-aether-window';
export function TaskView({ windows, slots }: { windows: WindowState[]; slots: Record<string, { x: number; y: number; scale: number }> }) {
  const desktops = useSystem((s) => s.desktops), activeId = useSystem((s) => s.activeDesktopId), activeWin = useSystem((s) => s.activeWindowId);
  const [renaming, setRenaming] = useState<string | null>(null), [over, setOver] = useState<string | null>(null);
  const ref = useFocusTrap(true, '.tv-win');
  const menu = (d: VirtualDesktop) => [
    { label: 'Rename', onSelect: () => setRenaming(d.id) },
    { label: 'Wallpaper for this desktop', submenu: [{ label: 'Same as system', checked: !d.wallpaper, onSelect: () => act.setDesktopWallpaper(d.id, null) }, { separator: true }, ...WALLPAPERS.map((w) => ({ label: w.name, checked: d.wallpaper === w.id, onSelect: () => act.setDesktopWallpaper(d.id, w.id) }))] },
    { separator: true }, { label: 'Close desktop', disabled: desktops.length < 2, onSelect: () => act.closeDesktop(d.id) },
  ];
  return (
    <div className="taskview" ref={ref} role="dialog" aria-label="Task View" data-panel onPointerDown={(e) => { if (e.target === e.currentTarget) act.closePanel(); }}>
      <ul className="tv-desks" aria-label="Desktops">
        {desktops.map((d) => (
          <li key={d.id} className="tv-desk" data-active={d.id === activeId || undefined} data-over={over === d.id || undefined}
            onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG)) { e.preventDefault(); setOver(d.id); } }} onDragLeave={() => setOver(null)}
            onDrop={(e) => { setOver(null); const id = e.dataTransfer.getData(DRAG); if (id) act.moveWindowToDesktop(id, d.id); }} onContextMenu={(e) => act.openMenu(e, menu(d), d.name)}>
            <button type="button" className="tv-desk-btn" aria-label={`${d.name}${d.id === activeId ? ', current' : ''}`} aria-current={d.id === activeId || undefined} onClick={() => (d.id === activeId ? act.closePanel() : act.switchDesktop(d.id))}><DesktopThumb desktop={d} /></button>
            {renaming === d.id ? <InlineRename value={d.name} onDone={(v) => { if (v) act.renameDesktop(d.id, v); setRenaming(null); }} /> : <button type="button" className="tv-desk-name truncate" data-tip="Rename" onClick={() => setRenaming(d.id)}>{d.name}</button>}
            {desktops.length > 1 && <button type="button" className="tv-x" aria-label={`Close ${d.name}`} onClick={() => act.closeDesktop(d.id)}><X size={13} /></button>}
          </li>
        ))}
        <li><button type="button" className="tv-add" onClick={() => act.createDesktop()}><Plus size={20} /><span>New desktop</span></button></li>
      </ul>
      {!windows.length && <p className="tv-empty">No open windows on this desktop. Drag one here from another desktop, or open an app.</p>}
      {windows.map((w) => {
        const s = slots[w.id];
        if (!s) return null;
        const b = resolveBounds(w, workArea());
        return (
          <div key={w.id} className="tv-item" style={{ left: s.x, top: s.y - 34, width: b.width * s.scale, height: b.height * s.scale + 34 }} data-active={w.id === activeWin || undefined}>
            <div className="tv-label"><AppIcon id={w.appId} size={18} /><span className="truncate grow">{w.title}</span><IconButton small label={`Close ${w.title}`} onClick={() => act.closeWindow(w.id)}><X size={14} /></IconButton></div>
            <button type="button" className="tv-win" aria-label={`Switch to ${w.title}${w.isMinimized ? ' (minimized)' : ''}`} draggable onDragStart={(e) => { e.dataTransfer.setData(DRAG, w.id); e.dataTransfer.effectAllowed = 'move'; const ic = e.currentTarget.parentElement?.querySelector('svg'); if (ic) e.dataTransfer.setDragImage(ic, 9, 9); }}
              onClick={() => { act.closePanel(); act.focusWindow(w.id); }} onContextMenu={(e) => act.openMenu(e, windowMenu(w.id), w.title)} />
          </div>
        );
      })}
    </div>
  );
}
