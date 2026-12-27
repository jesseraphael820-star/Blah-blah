import { FilePlus, FolderPlus, Grid2x2, Images, LayoutGrid, Monitor, Paintbrush, RefreshCw } from 'lucide-react';
import * as act from '@/app/actions';
import { getState, type MenuItem, setState } from '@/app/systemStore';
import { DESKTOP } from '@/services/filesystem';
import { WALLPAPERS } from '@/services/wallpapers';

export type IconSort = 'name' | 'type' | 'modified';
export function desktopMenu(sort: (k: IconSort) => void, refresh: () => void): MenuItem[] {
  const { settings, clipboard } = getState();
  const nextWallpaper = () => { const i = WALLPAPERS.findIndex((w) => w.id === settings.wallpaper); act.setWallpaper(WALLPAPERS[(i + 1) % WALLPAPERS.length].id, true); };
  return [
    { label: 'View', icon: <LayoutGrid size={16} />, submenu: [
      ...(['large', 'medium', 'small'] as const).map((v) => ({ label: `${v[0].toUpperCase()}${v.slice(1)} icons`, checked: settings.iconSize === v, onSelect: () => act.updateSettings({ iconSize: v }) })),
      { separator: true }, { label: 'Show desktop icons', checked: settings.desktopIcons, onSelect: () => act.updateSettings({ desktopIcons: !settings.desktopIcons }) }] },
    { label: 'Sort by', icon: <Grid2x2 size={16} />, submenu: [{ label: 'Name', onSelect: () => sort('name') }, { label: 'Type', onSelect: () => sort('type') }, { label: 'Date modified', onSelect: () => sort('modified') }] },
    { label: 'Refresh', icon: <RefreshCw size={16} />, onSelect: refresh },
    { separator: true },
    { label: 'New folder', icon: <FolderPlus size={16} />, onSelect: () => { const n = act.createFolder(DESKTOP); setState({ renamingIcon: n.id, iconSelection: [n.id] }); } },
    { label: 'New text document', icon: <FilePlus size={16} />, onSelect: () => { const n = act.createFile(DESKTOP, { name: 'New text document.txt', content: '' }); setState({ renamingIcon: n.id, iconSelection: [n.id] }); } },
    { label: 'Paste', disabled: !clipboard, onSelect: () => act.pasteItems(DESKTOP) },
    { separator: true },
    { label: 'Next wallpaper', icon: <Images size={16} />, onSelect: nextWallpaper },
    { label: 'Display settings', icon: <Monitor size={16} />, onSelect: () => { act.openApp('settings', { page: 'system', anchor: 'scale' }); } },
    { label: 'Personalize', icon: <Paintbrush size={16} />, onSelect: () => { act.openApp('settings', { page: 'personalization' }); } },
  ];
}
