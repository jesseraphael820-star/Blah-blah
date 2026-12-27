import { type ReactNode, useId } from 'react';
import type { AppId } from '@/app/systemTypes';

/**
 * Original icon family. Shared rules: 48-unit grid, light from the top-left, two or three stacked
 * layers, a single inner highlight. Silhouettes differ on purpose so they read at 20 px.
 */
type Stop = [number, string, number?];
const L = ({ id, s, v = '0,0,1,1' }: { id: string; s: Stop[]; v?: string }) => {
  const [x1, y1, x2, y2] = v.split(',');
  return <linearGradient id={id} x1={x1} y1={y1} x2={x2} y2={y2}>{s.map(([o, c, a]) => <stop key={o} offset={o} stopColor={c} stopOpacity={a} />)}</linearGradient>;
};
export interface IconProps { size?: number; className?: string }
function Svg({ size = 32, className, children, vb = '0 0 48 48' }: IconProps & { children: ReactNode; vb?: string }) {
  return <svg width={size} height={size} viewBox={vb} className={className} aria-hidden="true" focusable="false">{children}</svg>;
}
const useIds = () => { const base = useId().replace(/[^a-zA-Z0-9]/g, ''); return (n: string) => `i${base}${n}`; };
const u = (id: string) => `url(#${id})`;

const GEAR = (() => {
  // Eight-tooth gear with flat, machined crowns.
  const pts: string[] = [];
  const n = 8, R = 21, r = 16.4;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    for (const [d, rad] of [[-0.30, r], [-0.175, R], [0.175, R], [0.30, r]]) pts.push(`${(24 + Math.cos(a + d) * rad).toFixed(2)} ${(24 + Math.sin(a + d) * rad).toFixed(2)}`);
  }
  return `M${pts.join('L')}Z`;
})();

function ExplorerIcon(p: IconProps) { const i = useIds(); return <Svg {...p}><defs>
  <L id={i('a')} s={[[0, '#f7c65a'], [1, '#d98a1f']]} v="0,0,0,1" /><L id={i('b')} s={[[0, '#ffe9ad'], [0.5, '#ffd064'], [1, '#f2a736']]} v="0,0,.4,1" /><L id={i('c')} s={[[0, '#ffffff'], [1, '#cfe7ef']]} /></defs>
  <path d="M5 13a4 4 0 0 1 4-4h9.2a4 4 0 0 1 2.9 1.2L24 13h15a4 4 0 0 1 4 4v20a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3Z" fill={u(i('a'))} />
  <path d="M10 16.5h28a1.5 1.5 0 0 1 1.5 1.5v10h-31V18a1.5 1.5 0 0 1 1.5-1.5Z" fill={u(i('c'))} />
  <path d="M3.6 24.2A3 3 0 0 1 6.6 21h11.3c.9 0 1.7.4 2.3 1l1.6 1.5h19.6a3 3 0 0 1 3 3.3l-1 10.5a3 3 0 0 1-3 2.7H7.9a3 3 0 0 1-3-2.7Z" fill={u(i('b'))} />
  <path d="M6.6 21.7h11.3c.7 0 1.3.3 1.8.7l1.9 1.8h19.8" fill="none" stroke="#fff6da" strokeWidth="1.1" strokeLinecap="round" opacity=".9" /></Svg>; }
function SettingsIcon(p: IconProps) { const i = useIds(); return <Svg {...p}><defs>
  <L id={i('a')} s={[[0, '#eef4fa'], [0.45, '#a9b9cb'], [1, '#5f7187']]} /><L id={i('b')} s={[[0, '#4a5b70'], [1, '#9fb1c4']]} /><L id={i('c')} s={[[0, '#7fe0ea'], [1, '#2a86b8']]} /></defs>
  <path d={GEAR} fill={u(i('a'))} stroke="#fff" strokeOpacity=".5" strokeWidth=".8" strokeLinejoin="round" />
  <circle cx="24" cy="24" r="11.4" fill={u(i('b'))} /><circle cx="24" cy="24" r="9.6" fill="#1d2a3a" /><circle cx="24" cy="24" r="5.6" fill="none" stroke={u(i('c'))} strokeWidth="3" />
  <path d="M24 5.4a18.6 18.6 0 0 1 13 5.3" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1" strokeLinecap="round" /></Svg>; }
function BrowserIcon(p: IconProps) { const i = useIds(); return <Svg {...p}><defs>
  <L id={i('a')} s={[[0, '#7fe9df'], [0.5, '#2b9fd9'], [1, '#2c4fc4']]} /><L id={i('b')} s={[[0, '#ffd59a'], [1, '#ff7f5c']]} /><L id={i('c')} s={[[0, '#ffffff', 0.75], [1, '#ffffff', 0]]} v="0,0,0,1" /></defs>
  <path d="M8.5 34.5C1.9 38.6 1.2 42.4 5 43.3c5.7 1.3 18.5-4.8 28.6-13.7S48.7 11.7 45.5 7.5C43.7 5.1 38.7 6.3 32.5 10.2" fill="none" stroke={u(i('b'))} strokeWidth="3" strokeLinecap="round" />
  <circle cx="24" cy="24" r="15.5" fill={u(i('a'))} /><ellipse cx="21" cy="16.5" rx="10" ry="6" fill={u(i('c'))} transform="rotate(-24 21 16.5)" />
  <path d="M37.8 17.1C36 21.5 32.3 26 27.4 30.2c-5.4 4.6-11 7.8-15.4 9.2" fill="none" stroke={u(i('b'))} strokeWidth="3" strokeLinecap="round" /><circle cx="41.5" cy="8.6" r="3.2" fill="#fff1d6" /></Svg>; }
function TerminalIcon(p: IconProps) { const i = useIds(); return <Svg {...p}><defs>
  <L id={i('a')} s={[[0, '#33415a'], [1, '#0c121d']]} v="0,0,.6,1" /><L id={i('b')} s={[[0, '#b7ffe0'], [1, '#37d6a2']]} /></defs>
  <rect x="3.5" y="7" width="41" height="34" rx="6" fill={u(i('a'))} /><path d="M3.5 13a6 6 0 0 1 6-6h29a6 6 0 0 1 6 6v2.5h-41Z" fill="#4b5d7b" /><path d="M9.5 7.5h29" stroke="#a9bddb" strokeOpacity=".7" strokeLinecap="round" />
  <circle cx="9.5" cy="11.3" r="1.3" fill="#c7d5ea" /><circle cx="14" cy="11.3" r="1.3" fill="#c7d5ea" opacity=".6" />
  <path d="m11 22 6.5 5.5L11 33" fill="none" stroke="#37d6a2" strokeOpacity=".28" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /><path d="m11 22 6.5 5.5L11 33" fill="none" stroke={u(i('b'))} strokeWidth="3.3" strokeLinecap="round" strokeLinejoin="round" /><path d="M22 33.5h11" stroke="#dfeaf8" strokeWidth="3.2" strokeLinecap="round" /></Svg>; }
function NotesIcon(p: IconProps) { const i = useIds(); return <Svg {...p}><defs>
  <L id={i('a')} s={[[0, '#ffffff'], [1, '#d9e3f0']]} v="0,0,.5,1" /><L id={i('b')} s={[[0, '#7f8df5'], [1, '#4b4fc4']]} v="0,0,0,1" /><L id={i('c')} s={[[0, '#aebfd6'], [1, '#e8eff8']]} /></defs>
  <path d="M9 9a5 5 0 0 1 5-5h20a5 5 0 0 1 5 5v30a5 5 0 0 1-5 5H14a5 5 0 0 1-5-5Z" fill={u(i('b'))} transform="rotate(-6 24 24)" />
  <path d="M11 9a4 4 0 0 1 4-4h15.5L41 15.5V39a4 4 0 0 1-4 4H15a4 4 0 0 1-4-4Z" fill={u(i('a'))} /><path d="M30.5 5 41 15.5h-7a3.5 3.5 0 0 1-3.5-3.5Z" fill={u(i('c'))} />
  <g strokeLinecap="round" strokeWidth="2.4"><path d="M17 17h8" stroke="#5a60d6" /><path d="M17 23.5h18M17 29.5h18M17 35.5h11" stroke="#93a5bf" /></g></Svg>; }
function CalculatorIcon(p: IconProps) { const i = useIds(); return <Svg {...p}><defs>
  <L id={i('a')} s={[[0, '#5d6d84'], [1, '#263143']]} v="0,0,.5,1" /><L id={i('b')} s={[[0, '#c9f5ee'], [1, '#6fc9d3']]} /></defs>
  <rect x="9" y="3.5" width="30" height="41" rx="6" fill={u(i('a'))} /><path d="M15 4h18" stroke="#c3d1e5" strokeOpacity=".7" strokeLinecap="round" /><rect x="13" y="8" width="22" height="9.5" rx="2.5" fill={u(i('b'))} /><path d="M27 14.7h5" stroke="#17424a" strokeWidth="2" strokeLinecap="round" />
  {[0, 1, 2].flatMap((y) => [0, 1, 2].map((x) => <rect key={`${x}${y}`} x={13 + x * 8} y={21.5 + y * 6.8} width="6" height="4.8" rx="1.6" fill={x === 2 ? (y === 2 ? '#ff9a5c' : '#8ea4c2') : '#dbe5f2'} />))}</Svg>; }
function PhotosIcon(p: IconProps) { const i = useIds(); return <Svg {...p}><defs>
  <clipPath id={i('k')}><rect x="4" y="8" width="40" height="32" rx="6" /></clipPath><L id={i('a')} s={[[0, '#7a6cf0'], [0.55, '#e782b6'], [1, '#ffc38a']]} v="0,0,0,1" /><L id={i('b')} s={[[0, '#3f63c9'], [1, '#1f2f7a']]} v="0,0,0,1" /><L id={i('c')} s={[[0, '#37bcae'], [1, '#135c74']]} v="0,0,0,1" /></defs>
  <g clipPath={u(i('k'))}><rect x="4" y="8" width="40" height="32" fill={u(i('a'))} /><circle cx="33" cy="19" r="5" fill="#fff3d9" /><path d="M-2 36 14 18l17 24H-2Z" fill={u(i('b'))} /><path d="M12 42 29 25l19 17Z" fill={u(i('c'))} /></g>
  <rect x="4.5" y="8.5" width="39" height="31" rx="5.5" fill="none" stroke="#fff" strokeOpacity=".55" /></Svg>; }
function ClockIcon(p: IconProps) { const i = useIds(); return <Svg {...p}><defs>
  <L id={i('a')} s={[[0, '#ffffff'], [1, '#c5d3e4']]} /><L id={i('b')} s={[[0, '#39507a'], [1, '#141d33']]} /></defs>
  <circle cx="24" cy="24" r="20.5" fill={u(i('a'))} /><circle cx="24" cy="24" r="16.5" fill={u(i('b'))} />
  <g stroke="#a9bedd" strokeWidth="2" strokeLinecap="round"><path d="M24 10.5v2M24 35.5v2M10.5 24h2M35.5 24h2" /></g><path d="M24 15v9l6.5 4" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /><path d="M24 24 17 31" stroke="#ff8d5c" strokeWidth="1.8" strokeLinecap="round" /><circle cx="24" cy="24" r="2.2" fill="#ff8d5c" /></Svg>; }
function TaskManagerIcon(p: IconProps) { const i = useIds(); return <Svg {...p}><defs>
  <L id={i('a')} s={[[0, '#e9f3f2'], [1, '#b3c9cc']]} /><L id={i('b')} s={[[0, '#1f4c57'], [1, '#0d232c']]} v="0,0,0,1" /></defs>
  <path d="M24 2.5 43 10v14c0 11-8 18-19 21.5C13 42 5 35 5 24V10Z" fill={u(i('a'))} /><path d="M24 6.5 39.5 12.6V24c0 8.7-6.2 14.4-15.5 17.4C14.7 38.4 8.5 32.7 8.5 24V12.6Z" fill={u(i('b'))} />
  <path d="M9 26h7l3.5-8.5 6 15.5 4.5-11 2 4h7" fill="none" stroke="#6ff0c4" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></Svg>; }
function MediaIcon(p: IconProps) { const i = useIds(); return <Svg {...p}><defs>
  <L id={i('a')} s={[[0, '#2b2f45'], [1, '#0d0f1a']]} /><L id={i('b')} s={[[0, '#ffb27a'], [1, '#e2476f']]} /></defs>
  <circle cx="21" cy="24" r="18" fill={u(i('a'))} /><g fill="none" stroke="#8f97bd" strokeOpacity=".45"><circle cx="21" cy="24" r="14.5" /><circle cx="21" cy="24" r="11.5" /></g><circle cx="21" cy="24" r="8" fill={u(i('b'))} /><circle cx="21" cy="24" r="1.8" fill="#fff5ea" />
  <path d="M42 5v24.5a5 5 0 1 1-3.6-4.8V11.5L31 13V8.2Z" fill={u(i('b'))} stroke="#fff" strokeOpacity=".4" strokeWidth=".8" /></Svg>; }
function PaintIcon(p: IconProps) { const i = useIds(); return <Svg {...p}><defs>
  <L id={i('a')} s={[[0, '#fdf4e6'], [1, '#dcbf9a']]} /><L id={i('b')} s={[[0, '#5f8fe8'], [1, '#2a4fae']]} /></defs>
  <path d="M22 7C11 7 3 14.5 3 24s7.5 17.5 17.5 17.5c3.5 0 4.5-2.2 3.6-4.6-1.2-3.2.6-5.9 4.2-5.9H34c5 0 8-3.2 8-8C42 13.5 33 7 22 7Z" fill={u(i('a'))} />
  <circle cx="11.5" cy="24" r="3" fill="#e4573d" /><circle cx="16" cy="16" r="3" fill="#f0b429" /><circle cx="24.5" cy="13.5" r="3" fill="#37a87f" /><circle cx="14.5" cy="32" r="2.8" fill="#7b57c9" />
  <path d="M43.7 4.8c1.5 1.2 1.7 3.2.6 4.7L32.5 25.6l-4.9-3.9L40 5.3c.9-1.2 2.6-1.5 3.7-.5Z" fill={u(i('b'))} /><path d="M32.5 25.6c-1 3.7-4 5.5-8 5.4 1.8-1.4 1.2-3 1.5-5.2.3-2 1-3.2 1.6-4.1Z" fill="#26324c" /></Svg>; }
function CalendarIcon(p: IconProps) { const i = useIds(); return <Svg {...p}><defs>
  <L id={i('a')} s={[[0, '#ffffff'], [1, '#dde6f1']]} v="0,0,0,1" /><L id={i('b')} s={[[0, '#ff8f7a'], [1, '#d9405a']]} v="0,0,0,1" /></defs>
  <rect x="5" y="7" width="38" height="36" rx="6.5" fill={u(i('a'))} /><path d="M5 13.5A6.5 6.5 0 0 1 11.5 7h25a6.5 6.5 0 0 1 6.5 6.5V18H5Z" fill={u(i('b'))} /><g stroke="#f3f6fb" strokeWidth="3" strokeLinecap="round"><path d="M15 4v6M33 4v6" /></g>
  {[0, 1, 2].flatMap((y) => [0, 1, 2, 3].map((x) => <rect key={`${x}${y}`} x={11 + x * 7.2} y={23 + y * 6} width="4.4" height="3.6" rx="1.2" fill={x === 2 && y === 1 ? '#d9405a' : '#a6b6cb'} opacity={y === 2 && x > 1 ? 0.35 : 1} />))}</Svg>; }
export function AssistantIcon(p: IconProps) { const i = useIds(); return <Svg {...p}><defs>
  <L id={i('a')} s={[[0, '#c9fff4'], [0.5, '#46c0dc'], [1, '#6a55e0']]} /><L id={i('b')} s={[[0, '#ffe3b0'], [1, '#ff8a6b']]} /></defs>
  {/* Three aperture blades: the shape that completes the system logo's centre. */}
  {[0, 120, 240].map((r) => <path key={r} d="M24 3.5A20.5 20.5 0 0 1 43.7 18.4 17 17 0 0 0 24 13.2 11 11 0 0 0 16.7 16 20 20 0 0 1 24 3.5Z" fill={u(i('a'))} transform={`rotate(${r} 24 24)`} opacity={r === 0 ? 1 : r === 120 ? 0.82 : 0.66} />)}
  <circle cx="24" cy="24" r="5.6" fill={u(i('b'))} /></Svg>; }

const ICONS: Record<AppId, (p: IconProps) => ReactNode> = {
  explorer: ExplorerIcon, settings: SettingsIcon, browser: BrowserIcon, terminal: TerminalIcon, notes: NotesIcon, calculator: CalculatorIcon, photos: PhotosIcon,
  clock: ClockIcon, taskmanager: TaskManagerIcon, media: MediaIcon, paint: PaintIcon, calendar: CalendarIcon, assistant: AssistantIcon,
};
export function AppIcon({ id, ...p }: IconProps & { id: AppId }) { const C = ICONS[id]; return <C {...p} />; }

/* ---------- system and file icons ---------- */
export function LogoMark({ size = 24, className, mono }: IconProps & { mono?: boolean }) { const i = useIds(); return <Svg size={size} className={className}><defs>
  <linearGradient id={i('a')} x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse"><stop stopColor="#b9f4f1" /><stop offset=".5" stopColor="#4fb4dc" /><stop offset="1" stopColor="#6f5be0" /></linearGradient></defs>
  <g fill={mono ? 'currentColor' : u(i('a'))}><path d="M8 4H22V14.3A10 10 0 0 0 14.3 22H4V8A4 4 0 0 1 8 4Z" /><path d="M26 4H40A4 4 0 0 1 44 8V22H33.7A10 10 0 0 0 26 14.3Z" /><path d="M4 26H14.3A10 10 0 0 0 22 33.7V44H8A4 4 0 0 1 4 40Z" /><path d="M33.7 26H44V40A4 4 0 0 1 40 44H26V33.7A10 10 0 0 0 33.7 26Z" /></g></Svg>; }
export function ThisPcIcon(p: IconProps) { const i = useIds(); return <Svg {...p}><defs>
  <L id={i('a')} s={[[0, '#e6eef7'], [1, '#8fa3bb']]} v="0,0,0,1" /><L id={i('b')} s={[[0, '#5fe0d8'], [0.5, '#3a7fd6'], [1, '#5a3fc0']]} /></defs>
  <path d="M18 33h12l1.5 7h-15Z" fill="#7b8ea6" /><rect x="12" y="39" width="24" height="4" rx="2" fill={u(i('a'))} /><rect x="3" y="6" width="42" height="29" rx="5" fill={u(i('a'))} /><rect x="6" y="9" width="36" height="23" rx="2.5" fill={u(i('b'))} /><path d="M6 26C16 17 26 30 42 15v14.5A2.5 2.5 0 0 1 39.5 32h-31A2.5 2.5 0 0 1 6 29.5Z" fill="#fff" opacity=".22" /></Svg>; }
export function RecycleIcon({ full, ...p }: IconProps & { full?: boolean }) { const i = useIds(); return <Svg {...p}><defs>
  <L id={i('a')} s={[[0, '#f2f8fc', 0.95], [1, '#8fb3c9', 0.9]]} /><L id={i('b')} s={[[0, '#d5e5ef'], [1, '#7f9fb5']]} v="0,0,0,1" /></defs>
  {full && <g><path d="m13 12 7-8 9 5-3 9Z" fill="#fff" /><path d="m24 13 8-7 7 8-6 6Z" fill="#ffe0a0" /><path d="M20 4l9 5-4 1Z" fill="#c7d6e2" /></g>}
  <path d="M8 13h32l-3.2 28.3A4 4 0 0 1 32.8 45H15.2a4 4 0 0 1-4-3.7Z" fill={u(i('a'))} /><ellipse cx="24" cy="13" rx="17" ry="4" fill={u(i('b'))} /><ellipse cx="24" cy="13.4" rx="14.2" ry="2.6" fill={full ? '#a9bfce' : '#4b6577'} />
  <g fill="none" stroke="#2f7fa8" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M18.5 32.5a6.5 6.5 0 0 1 2.7-7.7M22.5 22.8a6.5 6.5 0 0 1 7.8 5M28.6 34.6a6.5 6.5 0 0 1-6.9 1.2" /><path d="m18 24.5 3.4.2-.2 3.3M27.6 29l2.9-.9.7-3M24.8 38l-3.2-2 1.7-2.7" /></g></Svg>; }
export function DriveIcon(p: IconProps) { const i = useIds(); return <Svg {...p}><defs><L id={i('a')} s={[[0, '#eef4fa'], [1, '#a7b8ca']]} v="0,0,0,1" /><L id={i('b')} s={[[0, '#8295ab'], [1, '#4f6177']]} v="0,0,0,1" /></defs>
  <path d="M11.5 12h25a3 3 0 0 1 2.9 2.2L44 29H4l4.6-14.8A3 3 0 0 1 11.5 12Z" fill={u(i('a'))} /><rect x="4" y="27" width="40" height="11" rx="3.5" fill={u(i('b'))} /><rect x="9" y="31" width="14" height="3" rx="1.5" fill="#1f2c3c" /><circle cx="37.5" cy="32.5" r="1.9" fill="#6ff0c4" /></Svg>; }
const TAB: Record<string, [string, string, string]> = { desktop: ['#6cc6e6', '#2f7fb8', 'm17 27h14v8H17zM21 38h6'], documents: ['#a9b7ca', '#64768e', 'M18 26h12M18 30.5h12M18 35h7'], downloads: ['#7fd6a5', '#2f9a72', 'M24 25v10m-4.5-4 4.5 4.5 4.5-4.5'], pictures: ['#c59cf0', '#7a53c4', 'm16 36 6-7 4 4 2.5-2.5L33 36Z'], music: ['#ff9f97', '#d14f6b', 'M21 35V26l8-1.5V33'], videos: ['#ffc074', '#d97a2b', 'm20.5 25.5 8.5 5-8.5 5Z'] };
export function FolderIcon({ variant, ...p }: IconProps & { variant?: string }) { const i = useIds(); const t = variant ? TAB[variant] : undefined; const [a, b] = t ?? ['#ffd873', '#e79a2c']; return <Svg {...p}><defs><L id={i('a')} s={[[0, a], [1, b]]} v="0,0,.3,1" /></defs>
  <path d="M5 13a4 4 0 0 1 4-4h9a4 4 0 0 1 2.9 1.2L24 13.5h15a4 4 0 0 1 4 4V36a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4Z" fill={b} /><path d="M4 22a3 3 0 0 1 3-3h34a3 3 0 0 1 3 3v14a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z" fill={u(i('a'))} /><path d="M7 19.6h34" stroke="#fff" strokeOpacity=".6" strokeLinecap="round" />
  {t && <path d={t[2]} fill="none" stroke="#fff" strokeOpacity=".92" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />}</Svg>; }
export function FileIcon({ type, ...p }: IconProps & { type: 'text' | 'audio' | 'image' | 'other' }) { const i = useIds(); return <Svg {...p}><defs><L id={i('a')} s={[[0, '#ffffff'], [1, '#d3deeb']]} v="0,0,.4,1" /></defs>
  <path d="M10 8a4 4 0 0 1 4-4h14l10 10v26a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4Z" fill={u(i('a'))} /><path d="M28 4l10 10h-6.5A3.5 3.5 0 0 1 28 10.5Z" fill="#a9bcd2" />
  {type === 'text' && <path d="M16 20h16M16 26h16M16 32h10" stroke="#6f86a4" strokeWidth="2.2" strokeLinecap="round" />}
  {type === 'audio' && <g><path d="M20 34V21l10-2v12" fill="none" stroke="#d9486b" strokeWidth="2.4" strokeLinejoin="round" /><circle cx="17.5" cy="34" r="3" fill="#d9486b" /><circle cx="27.5" cy="31.5" r="3" fill="#d9486b" /></g>}
  {type === 'image' && <path d="m14.5 36 6.5-9 4.5 5.5 3-3.5 5 7Z" fill="#7a63d8" />}
  {type === 'other' && <path d="M19 24h10v10H19z" fill="none" stroke="#8a9cb4" strokeWidth="2.2" strokeLinejoin="round" />}</Svg>; }

/* ---------- empty-state illustrations ---------- */
export function EmptyArt({ kind }: { kind: 'bell' | 'folder' | 'search' | 'bin' | 'calendar' | 'music' | 'note' }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  const art: Record<typeof kind, ReactNode> = {
    bell: <><path {...common} d="M36 54h32M42 54V38a10 10 0 0 1 20 0v16" /><path d="M48 60a4 4 0 0 0 8 0" {...common} stroke="var(--accent-text)" /><path {...common} opacity=".5" d="M28 34a24 24 0 0 1 8-14M76 34a24 24 0 0 0-8-14" /></>,
    folder: <><path {...common} d="M24 26h18l6 6h32v30a4 4 0 0 1-4 4H28a4 4 0 0 1-4-4Z" /><path {...common} stroke="var(--accent-text)" d="M42 50h20" /><path {...common} opacity=".5" d="M32 18h40" /></>,
    search: <><circle {...common} cx="48" cy="40" r="17" /><path {...common} stroke="var(--accent-text)" d="m61 53 13 13" strokeWidth="3" /><path {...common} opacity=".5" d="M39 40a9 9 0 0 1 9-9" /></>,
    bin: <><path {...common} d="M32 30h40l-4 36a3 3 0 0 1-3 3H39a3 3 0 0 1-3-3Z" /><path {...common} stroke="var(--accent-text)" d="M28 24h48" /><path {...common} opacity=".5" d="M46 40v18M58 40v18" /></>,
    calendar: <><rect {...common} x="28" y="22" width="48" height="44" rx="6" /><path {...common} d="M28 36h48M40 16v10M64 16v10" /><circle cx="52" cy="50" r="5" fill="var(--accent-text)" /></>,
    music: <><path {...common} d="M42 60V26l28-6v34" /><circle {...common} cx="36" cy="60" r="6" stroke="var(--accent-text)" /><circle {...common} cx="64" cy="54" r="6" stroke="var(--accent-text)" /></>,
    note: <><path {...common} d="M34 16h26l12 12v38a4 4 0 0 1-4 4H34a4 4 0 0 1-4-4V20a4 4 0 0 1 4-4Z" /><path {...common} stroke="var(--accent-text)" d="M40 40h22" /><path {...common} opacity=".5" d="M40 50h22M40 58h12" /></>,
  };
  return <svg className="illus" viewBox="0 0 104 84" aria-hidden="true">{art[kind]}</svg>;
}
