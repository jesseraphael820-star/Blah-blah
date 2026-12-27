import type { ReactNode } from 'react';
import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { seedEvents, seedFs, seedNotes } from '@/services/seed';
import type {
  AppId, AssistantMessage, CalendarEvent, Device, FsMap, Note, PanelId, Phase, RecentItem, Settings, SnapZone,
  StopwatchState, SystemNotification, TimerState, UpdateState, VirtualDesktop, WidgetId, WindowState,
} from './systemTypes';

/** Everything in here is written to localStorage (see services/persistence.ts). */
export interface PersistentState {
  settings: Settings;
  device: Device;
  pinned: AppId[];
  startPinned: AppId[];
  fs: FsMap;
  notes: Note[];
  events: CalendarEvent[];
  notifications: SystemNotification[];
  desktops: VirtualDesktop[];
  activeDesktopId: string;
  windows: WindowState[];
  iconPositions: Record<string, { col: number; row: number }>;
  recents: RecentItem[];
  searches: string[];
  assistant: AssistantMessage[];
  timers: { main: TimerState; focus: TimerState };
  stopwatch: StopwatchState;
  worldClocks: string[];
  update: UpdateState;
  favorites: string[];
  widgets: { id: WidgetId; hidden: boolean }[];
  quickNote: string;
  browser: { bookmarks: string[]; history: { url: string; time: number }[] };
  setupDone: boolean;
  welcomed: boolean;
}

export interface MenuItem {
  id?: string;
  label?: string;
  icon?: ReactNode;
  onSelect?: () => void;
  disabled?: boolean;
  danger?: boolean;
  /** Present → rendered as a checkable item. */
  checked?: boolean;
  shortcut?: string;
  separator?: boolean;
  submenu?: MenuItem[];
}
export interface MenuState { x: number; y: number; items: MenuItem[]; label: string; origin: HTMLElement | null }
export interface DialogState {
  id: string;
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel: string | null;
  danger?: boolean;
  input?: { label: string; value: string; validate?: (v: string) => string | null };
  resolve: (v: string | boolean | null) => void;
}

/** Transient UI state; lost on refresh by design. */
export interface SessionState {
  phase: Phase;
  view: { w: number; h: number };
  panel: PanelId | null;
  menu: MenuState | null;
  dialogs: DialogState[];
  toasts: string[];
  activeWindowId: string | null;
  switcher: { ids: string[]; index: number } | null;
  snapPreview: SnapZone | 'max' | null;
  clipboard: { mode: 'copy' | 'cut'; ids: string[] } | null;
  iconSelection: string[];
  renamingIcon: string | null;
  announcement: string;
  storageOk: boolean;
}
export type SystemState = PersistentState & SessionState;

export const defaultSettings = (): Settings => ({
  theme: 'aether-dark', accent: '#5cc4d6', wallpaper: 'aurora-glass', wallpaperMotion: true, transparency: true, motion: true,
  highContrast: false, textScale: 1, strongFocus: false, displayScale: 1, resolution: 'native', nightLight: false, brightness: 100,
  volume: 60, muted: false, sounds: false, corners: 'round',
  taskbar: { align: 'center', size: 'standard', autoHide: false, showNetwork: true, showVolume: true, showBattery: true, showWidgets: true, showAssistant: true, showDesktops: true },
  desktopIcons: true, iconSize: 'medium', notifications: true, notificationSound: true, snapWindows: true, restoreWindows: true,
  lockOnStart: false, idleLockMinutes: 0, batterySaver: false, hour12: false, clockSeconds: false, weekStart: 1, locale: 'default',
  userName: 'User', avatar: '#5cc4d6', keepRecents: true, keepSearches: true, keepAssistantHistory: true,
});

export const createPersistent = (): PersistentState => ({
  settings: defaultSettings(),
  device: {
    wifi: true, network: 'Aether Lab', bluetooth: true, airplane: false, focusMode: false,
    bluetoothDevices: [
      { id: 'bt-1', name: 'Halo Headphones', kind: 'headphones', connected: true },
      { id: 'bt-2', name: 'Pebble Mouse', kind: 'mouse', connected: true },
      { id: 'bt-3', name: 'Slate Keyboard', kind: 'keyboard', connected: false },
    ],
  },
  pinned: ['explorer', 'browser', 'notes', 'photos', 'terminal', 'settings'],
  startPinned: ['explorer', 'browser', 'settings', 'notes', 'photos', 'calendar', 'clock', 'calculator', 'paint', 'media', 'terminal', 'taskmanager'],
  fs: seedFs(), notes: seedNotes(), events: seedEvents(), notifications: [],
  desktops: [{ id: 'desk-1', name: 'Desktop 1', wallpaper: null }, { id: 'desk-2', name: 'Desktop 2', wallpaper: null }],
  activeDesktopId: 'desk-1', windows: [], iconPositions: {}, recents: [], searches: [], assistant: [],
  timers: { main: { duration: 300_000, endAt: null, remaining: 300_000, label: 'Timer' }, focus: { duration: 1_500_000, endAt: null, remaining: 1_500_000, label: 'Focus session' } },
  stopwatch: { startedAt: null, accumulated: 0, laps: [] },
  worldClocks: ['Asia/Tokyo', 'Europe/London', 'America/New_York'],
  update: { status: 'idle', progress: 0, build: '13000.1207', lastChecked: null, history: [{ name: 'Aether Desktop Edition, first concept build', date: Date.now(), build: '13000.1207' }] },
  favorites: ['art-strata'],
  widgets: (['clock', 'status', 'calendar', 'focus', 'note', 'files', 'wallpaper', 'weather'] as WidgetId[]).map((id) => ({ id, hidden: false })),
  quickNote: '',
  browser: { bookmarks: ['aether://welcome', 'aether://design', 'aether://help'], history: [] },
  setupDone: false, welcomed: false,
});
export const PERSISTED_KEYS = Object.keys(createPersistent()) as (keyof PersistentState)[];

const createSession = (): SessionState => ({
  phase: 'boot', view: { w: 1440, h: 900 }, panel: null, menu: null, dialogs: [], toasts: [], activeWindowId: null, switcher: null,
  snapPreview: null, clipboard: null, iconSelection: [], renamingIcon: null, announcement: '', storageOk: true,
});

export const useSystem = create<SystemState>()(subscribeWithSelector(() => ({ ...createPersistent(), ...createSession() })));
export const getState = useSystem.getState;
export const setState = useSystem.setState;
/** Used by "Reset" and by tests. */
export const resetState = () => setState({ ...createPersistent(), ...createSession() });
