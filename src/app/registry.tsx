import { type ComponentType, lazy, type LazyExoticComponent, type ReactNode } from 'react';
import { APP_META, type AppMeta } from './appMeta';
import type { AppId, WindowState } from './systemTypes';
import { AppIcon } from '@/components/icons/AppIcons';

/** Every windowed app receives its own live window record. */
export interface AppProps { win: WindowState }
export interface AppDefinition extends AppMeta { icon: (size?: number) => ReactNode; component: LazyExoticComponent<ComponentType<AppProps>> | null }

const components: Record<AppId, AppDefinition['component']> = {
  explorer: lazy(() => import('@/apps/FileExplorer')), settings: lazy(() => import('@/apps/Settings')), browser: lazy(() => import('@/apps/Browser')),
  terminal: lazy(() => import('@/apps/Terminal')), notes: lazy(() => import('@/apps/Notes')), calculator: lazy(() => import('@/apps/Calculator')),
  photos: lazy(() => import('@/apps/Photos')), clock: lazy(() => import('@/apps/Clock')), taskmanager: lazy(() => import('@/apps/TaskManager')),
  media: lazy(() => import('@/apps/MediaPlayer')), paint: lazy(() => import('@/apps/Paint')), calendar: lazy(() => import('@/apps/Calendar')),
  assistant: null, // rendered by shell/AssistantPanel
};
export const APPS = Object.fromEntries(Object.values(APP_META).map((m) => [m.id, { ...m, icon: (size = 32) => <AppIcon id={m.id} size={size} />, component: components[m.id] }])) as Record<AppId, AppDefinition>;
