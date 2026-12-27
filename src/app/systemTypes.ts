/** Shared domain types for the whole simulation. */
export type ThemeId = 'aether-dark' | 'aether-light' | 'midnight' | 'arctic' | 'aurora';

export type AppId =
  | 'explorer' | 'settings' | 'browser' | 'terminal' | 'notes' | 'calculator' | 'photos' | 'clock'
  | 'taskmanager' | 'media' | 'paint' | 'calendar' | 'assistant';

export interface TaskbarSettings {
  align: 'center' | 'left';
  size: 'standard' | 'compact';
  autoHide: boolean;
  showNetwork: boolean;
  showVolume: boolean;
  showBattery: boolean;
  showWidgets: boolean;
  showAssistant: boolean;
  showDesktops: boolean;
}

export type CornerStyle = 'round' | 'soft' | 'square';
export type Resolution = 'native' | '1280x720' | '1440x900' | '1920x1080' | '2560x1440';

export interface Settings {
  theme: ThemeId;
  accent: string;
  wallpaper: string;
  wallpaperMotion: boolean;
  transparency: boolean;
  motion: boolean;
  highContrast: boolean;
  textScale: number;
  strongFocus: boolean;
  displayScale: number;
  resolution: Resolution;
  nightLight: boolean;
  brightness: number;
  volume: number;
  muted: boolean;
  sounds: boolean;
  corners: CornerStyle;
  taskbar: TaskbarSettings;
  desktopIcons: boolean;
  iconSize: 'small' | 'medium' | 'large';
  notifications: boolean;
  notificationSound: boolean;
  snapWindows: boolean;
  restoreWindows: boolean;
  lockOnStart: boolean;
  idleLockMinutes: number;
  batterySaver: boolean;
  hour12: boolean;
  clockSeconds: boolean;
  weekStart: 0 | 1;
  locale: string;
  userName: string;
  avatar: string;
  keepRecents: boolean;
  keepSearches: boolean;
  keepAssistantHistory: boolean;
}

export interface BluetoothDevice { id: string; name: string; kind: 'headphones' | 'mouse' | 'keyboard' | 'phone'; connected: boolean }

export interface Device {
  wifi: boolean;
  network: string | null;
  bluetooth: boolean;
  bluetoothDevices: BluetoothDevice[];
  airplane: boolean;
  focusMode: boolean;
}

export interface Bounds { x: number; y: number; width: number; height: number }
/** Fractions of the work area (0..1). */
export interface SnapZone { x: number; y: number; w: number; h: number }

export type WindowParams = Record<string, string>;

/** `x/y/width/height` are always the *restored* bounds; maximised and snapped geometry is derived. */
export interface WindowState extends Bounds {
  id: string;
  appId: AppId;
  title: string;
  isMinimized: boolean;
  isMaximized: boolean;
  snap: SnapZone | null;
  desktopId: string;
  zIndex: number;
  openedAt: number;
  /** Set for the duration of the exit animation. */
  closing?: boolean;
  /** Bumped to remount an app after "Reopen app" on the crash screen. */
  generation: number;
  params: WindowParams;
}

export interface VirtualDesktop { id: string; name: string; wallpaper: string | null }

export interface FsNode {
  id: string;
  parentId: string | null;
  name: string;
  kind: 'drive' | 'folder' | 'file';
  /** Text content (also used for SVG). */
  content?: string;
  /** Pointer to a binary asset: `builtin:<wallpaper id>`, `idb:<key>` or `track:<id>`. */
  ref?: string;
  size: number;
  created: number;
  modified: number;
  /** Protected nodes cannot be renamed, moved or deleted. */
  system?: boolean;
  trashed?: { at: number; parentId: string; path: string };
}
export type FsMap = Record<string, FsNode>;

export interface SystemNotification {
  id: string;
  title: string;
  body: string;
  source: AppId | 'system';
  time: number;
  read: boolean;
  action?: { label: string; command: string };
}

export interface Note { id: string; title: string; body: string; created: number; modified: number }
export interface CalendarEvent { id: string; date: string; title: string; time: string; notes: string; color: string }
export interface AssistantMessage { id: string; role: 'user' | 'assistant'; text: string; time: number; ok?: boolean }

export interface TimerState { duration: number; endAt: number | null; remaining: number; label: string }
export interface StopwatchState { startedAt: number | null; accumulated: number; laps: number[] }

export interface RecentItem { id: string; kind: 'app' | 'file'; ref: string; time: number }

export interface UpdateState {
  status: 'idle' | 'checking' | 'available' | 'installing' | 'restart' | 'current';
  progress: number;
  build: string;
  lastChecked: number | null;
  history: { name: string; date: number; build: string }[];
}

export type WidgetId = 'clock' | 'calendar' | 'note' | 'status' | 'files' | 'focus' | 'wallpaper' | 'weather';

export type PanelId = 'start' | 'search' | 'quick' | 'notifications' | 'widgets' | 'assistant' | 'taskview';
export type Phase = 'boot' | 'setup' | 'lock' | 'desktop' | 'shutdown' | 'restart' | 'off';
