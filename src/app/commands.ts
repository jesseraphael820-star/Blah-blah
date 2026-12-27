import * as act from './actions';
import { APP_META, isAppId } from './appMeta';
import { getState } from './systemStore';
import type { WindowParams } from './systemTypes';
import { DESKTOP } from '@/services/filesystem';

/** Named system actions: searchable, and addressable from notifications as strings. */
export interface SystemCommand { id: string; label: string; keywords: string; run: () => void }
export const COMMANDS: SystemCommand[] = [
  { id: 'lock', label: 'Lock the desktop', keywords: 'lock screen sign out session', run: act.lock },
  { id: 'restart', label: 'Restart the simulation', keywords: 'reboot power', run: act.restart },
  { id: 'shutdown', label: 'Shut down the simulation', keywords: 'power off turn off', run: act.shutDown },
  { id: 'setup', label: 'Run first-time setup', keywords: 'welcome onboarding oobe', run: act.startSetup },
  { id: 'new-desktop', label: 'Create a new desktop', keywords: 'virtual desktop workspace', run: () => act.switchDesktop(act.createDesktop()) },
  { id: 'task-view', label: 'Open Task View', keywords: 'windows overview virtual desktops', run: () => act.openPanel('taskview') },
  { id: 'show-desktop', label: 'Show the desktop', keywords: 'minimize all windows', run: act.showDesktop },
  { id: 'new-folder', label: 'New folder on the desktop', keywords: 'create folder', run: () => { act.createFolder(DESKTOP); } },
  { id: 'empty-bin', label: 'Empty Recycle Bin', keywords: 'delete trash', run: () => void act.emptyRecycleBin() },
  { id: 'toggle-theme', label: 'Switch between light and dark', keywords: 'theme mode night', run: act.toggleThemeMode },
  { id: 'toggle-focus', label: 'Turn focus mode on or off', keywords: 'do not disturb quiet dnd', run: () => act.setFocusMode(!getState().device.focusMode) },
  { id: 'toggle-mute', label: 'Mute or unmute', keywords: 'volume sound silence', run: () => act.updateSettings({ muted: !getState().settings.muted }) },
  { id: 'open-bin', label: 'Open Recycle Bin', keywords: 'trash deleted files restore', run: () => act.openApp('explorer', { folderId: 'recycle' }) },
];

/** Understands command ids, `open:<app>[:key=value&…]` and `restore:<ids>`. */
export function runCommand(command: string): void {
  if (command.startsWith('open:')) {
    const [, app, query] = command.split(':');
    if (!isAppId(app)) return;
    act.openApp(app, query ? (Object.fromEntries(new URLSearchParams(query)) as WindowParams) : {});
    return;
  }
  if (command.startsWith('restore:')) { act.restoreItems(command.slice(8).split(',')); return; }
  COMMANDS.find((c) => c.id === command)?.run();
}
export const appName = (id: string) => (isAppId(id) ? APP_META[id].name : 'System');
