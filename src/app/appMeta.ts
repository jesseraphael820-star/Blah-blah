import type { AppId } from './systemTypes';

/** Serializable half of the app registry. Kept free of components so services and tests can import it. */
export interface AppMeta {
  id: AppId;
  name: string;
  description: string;
  category: 'System' | 'Productivity' | 'Creativity' | 'Utilities';
  keywords: string[];
  defaultWidth: number;
  defaultHeight: number;
  minimumWidth: number;
  minimumHeight: number;
  supportsMultipleInstances: boolean;
  pinnable: boolean;
  searchable: boolean;
  /** `panel` apps open a shell surface instead of a window. */
  surface: 'window' | 'panel';
  /** Baseline used by the simulated Task Manager. */
  simulated: { memory: number; cpu: number };
}

const def = (m: Omit<AppMeta, 'pinnable' | 'searchable' | 'surface' | 'supportsMultipleInstances'> & Partial<AppMeta>): AppMeta =>
  ({ pinnable: true, searchable: true, surface: 'window', supportsMultipleInstances: false, ...m });

export const APP_META: Record<AppId, AppMeta> = {
  explorer: def({ id: 'explorer', name: 'File Explorer', description: 'Browse the virtual filesystem', category: 'System', keywords: ['files', 'folders', 'this pc', 'documents', 'recycle bin'], defaultWidth: 980, defaultHeight: 620, minimumWidth: 420, minimumHeight: 320, supportsMultipleInstances: true, simulated: { memory: 118, cpu: 0.8 } }),
  settings: def({ id: 'settings', name: 'Settings', description: 'Change how the desktop looks and behaves', category: 'System', keywords: ['preferences', 'options', 'control panel', 'configuration'], defaultWidth: 1020, defaultHeight: 700, minimumWidth: 380, minimumHeight: 380, simulated: { memory: 96, cpu: 0.6 } }),
  browser: def({ id: 'browser', name: 'Browser', description: 'Browse the web and the built-in guides', category: 'Productivity', keywords: ['web', 'internet', 'guides', 'help', 'docs'], defaultWidth: 1080, defaultHeight: 700, minimumWidth: 420, minimumHeight: 360, supportsMultipleInstances: true, simulated: { memory: 312, cpu: 2.4 } }),
  terminal: def({ id: 'terminal', name: 'Terminal', description: 'Type commands in a safe, simulated shell', category: 'Utilities', keywords: ['shell', 'console', 'command prompt', 'cmd'], defaultWidth: 780, defaultHeight: 480, minimumWidth: 360, minimumHeight: 240, supportsMultipleInstances: true, simulated: { memory: 42, cpu: 0.3 } }),
  notes: def({ id: 'notes', name: 'Notes', description: 'Write things down; saves as you type', category: 'Productivity', keywords: ['text', 'editor', 'write', 'notepad', 'markdown'], defaultWidth: 900, defaultHeight: 600, minimumWidth: 360, minimumHeight: 320, supportsMultipleInstances: true, simulated: { memory: 74, cpu: 0.4 } }),
  calculator: def({ id: 'calculator', name: 'Calculator', description: 'Everyday and scientific basics', category: 'Utilities', keywords: ['math', 'sum', 'arithmetic'], defaultWidth: 340, defaultHeight: 540, minimumWidth: 300, minimumHeight: 460, simulated: { memory: 28, cpu: 0.1 } }),
  photos: def({ id: 'photos', name: 'Photos', description: 'View original artwork and your own pictures', category: 'Creativity', keywords: ['pictures', 'images', 'gallery', 'artwork'], defaultWidth: 980, defaultHeight: 660, minimumWidth: 380, minimumHeight: 360, simulated: { memory: 186, cpu: 1.1 } }),
  clock: def({ id: 'clock', name: 'Clock', description: 'World clock, timer and stopwatch', category: 'Utilities', keywords: ['time', 'timer', 'stopwatch', 'alarm', 'world clock'], defaultWidth: 640, defaultHeight: 560, minimumWidth: 340, minimumHeight: 420, simulated: { memory: 34, cpu: 0.5 } }),
  taskmanager: def({ id: 'taskmanager', name: 'Task Manager', description: 'See and end running apps', category: 'System', keywords: ['processes', 'performance', 'cpu', 'memory', 'end task'], defaultWidth: 860, defaultHeight: 580, minimumWidth: 400, minimumHeight: 360, simulated: { memory: 52, cpu: 1.6 } }),
  media: def({ id: 'media', name: 'Media Player', description: 'Play original tracks or your own audio', category: 'Creativity', keywords: ['music', 'audio', 'songs', 'player', 'sound'], defaultWidth: 860, defaultHeight: 580, minimumWidth: 360, minimumHeight: 420, simulated: { memory: 142, cpu: 1.9 } }),
  paint: def({ id: 'paint', name: 'Paint', description: 'Draw with brushes and shapes', category: 'Creativity', keywords: ['draw', 'sketch', 'canvas', 'brush'], defaultWidth: 1000, defaultHeight: 680, minimumWidth: 400, minimumHeight: 380, simulated: { memory: 108, cpu: 1.2 } }),
  calendar: def({ id: 'calendar', name: 'Calendar', description: 'Plan your days', category: 'Productivity', keywords: ['events', 'schedule', 'date', 'month', 'agenda'], defaultWidth: 960, defaultHeight: 640, minimumWidth: 360, minimumHeight: 420, simulated: { memory: 64, cpu: 0.3 } }),
  assistant: def({ id: 'assistant', name: 'Aether Assistant', description: 'Ask the desktop to do things', category: 'System', keywords: ['ai', 'help', 'ask', 'voice', 'copilot'], defaultWidth: 420, defaultHeight: 600, minimumWidth: 340, minimumHeight: 400, surface: 'panel', simulated: { memory: 88, cpu: 0.7 } }),
};
export const ALL_APPS = Object.values(APP_META).sort((a, b) => a.name.localeCompare(b.name));
export const isAppId = (s: string): s is AppId => s in APP_META;
