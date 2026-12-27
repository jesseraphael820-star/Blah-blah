import { Maximize2, Minus, X } from 'lucide-react';
import * as act from '@/app/actions';
import { getState, type MenuItem } from '@/app/systemStore';
import { NARROW } from '@/app/actions/windows';
import { LAYOUTS, zoneName } from './snap';

/** Title bar and Task View menu; also the keyboard route to snapping and moving between desktops. */
export function windowMenu(id: string): MenuItem[] {
  const w = act.findWindow(id);
  if (!w) return [];
  const { desktops, view } = getState();
  const zones = [...LAYOUTS[0].zones, ...LAYOUTS[2].zones, ...LAYOUTS[3].zones, ...(view.w >= 1080 ? LAYOUTS[4].zones : [])];
  const floating = !w.isMaximized && !w.snap && !w.isMinimized;
  return [
    { label: 'Restore', disabled: floating, onSelect: () => act.restoreWindow(id) },
    { label: 'Minimize', icon: <Minus size={16} />, disabled: w.isMinimized, onSelect: () => act.minimizeWindow(id) },
    { label: 'Maximize', icon: <Maximize2 size={15} />, disabled: w.isMaximized, onSelect: () => act.toggleMaximize(id) },
    { label: 'Snap to', disabled: view.w < NARROW, submenu: zones.map((q) => ({ label: zoneName(q).replace(/^./, (c) => c.toUpperCase()), onSelect: () => act.snapWindow(id, q) })) },
    { label: 'Move to desktop', submenu: [...desktops.map((d) => ({ label: d.name, checked: d.id === w.desktopId, onSelect: () => act.moveWindowToDesktop(id, d.id) })), { separator: true }, { label: 'New desktop', onSelect: () => act.moveWindowToDesktop(id, act.createDesktop()) }] },
    { separator: true },
    { label: 'Close', icon: <X size={16} />, shortcut: 'Alt+Shift+W', onSelect: () => act.closeWindow(id) },
  ];
}
