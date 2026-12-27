import { Activity, ListTree, ShieldCheck } from 'lucide-react';
import { type PointerEvent, useEffect, useMemo, useState } from 'react';
import * as act from '@/app/actions';
import { APP_META } from '@/app/appMeta';
import { useTick } from '@/app/hooks';
import type { AppProps } from '@/app/registry';
import { getState, useSystem } from '@/app/systemStore';
import type { AppId, WindowState } from '@/app/systemTypes';
import { AppIcon, LogoMark } from '@/components/icons/AppIcons';
import { Button, Segmented } from '@/components/ui';
import { formatDuration } from '@/services/format';
import { appUsage, systemUsage, TOTAL_MEMORY, type Usage } from '@/services/metrics';

const N = 60;
const sample = (t: number) => { const s = getState(); return systemUsage(s.windows, s.activeWindowId, t); };
/** Single-series area chart with a crosshair readout. */
function Chart({ title, unit, data, max, value }: { title: string; unit: (v: number) => string; data: number[]; max: number; value: string }) {
  const [hover, setHover] = useState<number | null>(null), W = 600, H = 150;
  const x = (i: number) => (i / (N - 1)) * W, y = (v: number) => H - (Math.min(v, max) / max) * (H - 4) - 1, line = data.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const move = (e: PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); setHover(Math.max(0, Math.min(N - 1, Math.round(((e.clientX - r.left) / r.width) * (N - 1))))); };
  const pct = hover === null ? 0 : (hover / (N - 1)) * 100;
  return <figure className="tm-chart"><figcaption><span>{title}<small>Simulated, last 60 seconds</small></span><b className="num">{value}</b></figcaption>
    <div className="tm-plot" role="img" aria-label={`${title}, simulated: ${value} now, peak ${unit(Math.max(...data))} in the last minute`} onPointerMove={move} onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden><g className="grid">{[0.25, 0.5, 0.75].map((g) => <path key={g} d={`M0 ${H * g}H${W}`} />)}</g><path className="area" d={`${line}L${W} ${H}L0 ${H}Z`} /><path className="line" d={line} /></svg>
      {hover !== null && <><i className="cross" style={{ left: `${pct}%` }} /><i className="dot" style={{ left: `${pct}%`, top: `${(y(data[hover]) / H) * 100}%` }} /><span className="tip num" style={{ left: `clamp(56px, ${pct}%, calc(100% - 56px))` }}><b>{unit(data[hover])}</b> {N - 1 - hover}s ago</span></>}
    </div><div className="tm-axis num"><span>60s ago</span><span>{unit(max)} max</span><span>Now</span></div></figure>;
}
function Performance() {
  const [hist, setHist] = useState<Usage[]>(() => { const t = Date.now() / 1000; return Array.from({ length: N }, (_, i) => sample(t - (N - 1 - i))); });
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) setHist((h) => [...h.slice(1), sample(Date.now() / 1000)]); }, 1000); return () => clearInterval(t); }, []);
  const now = hist[N - 1], mem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory, nav = navigator as Navigator & { deviceMemory?: number };
  const real: [string, string][] = [['JavaScript heap', mem ? `${(mem.usedJSHeapSize / 1048576).toFixed(0)} MB` : 'Not exposed by this browser'], ['Logical processors', String(navigator.hardwareConcurrency || 'Unknown')], ['Device memory hint', nav.deviceMemory ? `${nav.deviceMemory} GB or more` : 'Not exposed'], ['Page elements', document.querySelectorAll('*').length.toLocaleString()]];
  return <div className="tm-perf scroll"><Chart title="Processor" unit={(v) => `${v.toFixed(0)}%`} data={hist.map((h) => h.cpu)} max={50} value={`${now.cpu.toFixed(0)}%`} /><Chart title="Memory" unit={(v) => `${(v / 1024).toFixed(1)} GB`} data={hist.map((h) => h.memory)} max={TOTAL_MEMORY / 2} value={`${(now.memory / 1024).toFixed(1)} of ${TOTAL_MEMORY / 1024} GB`} />
    <section className="tm-real"><h3>Your browser, measured</h3><p className="muted">The only real numbers on this page, as reported by the browser.</p><dl className="props">{real.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="num">{v}</dd></div>)}</dl></section></div>;
}
function Processes() {
  useTick(true, 1000);
  const windows = useSystem((s) => s.windows), active = useSystem((s) => s.activeWindowId), [sel, setSel] = useState<AppId | null>(null);
  const apps = useMemo(() => { const m = new Map<AppId, WindowState[]>(); for (const w of windows) if (!w.closing) m.set(w.appId, [...(m.get(w.appId) ?? []), w]); return [...m]; }, [windows]);
  const t = Date.now() / 1000, chosen = apps.find(([id]) => id === sel);
  const end = async () => { if (!chosen) return; const [id, ws] = chosen; if (await act.confirmDialog({ title: `End ${APP_META[id].name}?`, body: `${ws.length > 1 ? `All ${ws.length} windows close` : 'Its window closes'}. Saved notes and files are kept.`, confirmLabel: 'End task', danger: true })) act.closeApp(id); };
  const focus = () => { if (chosen) act.focusWindow([...chosen[1]].sort((a, b) => b.zIndex - a.zIndex)[0].id); };
  return <><div className="tm-table scroll"><table><thead><tr><th>App</th><th>Status</th><th className="n">Windows</th><th className="n">CPU</th><th className="n">Memory</th><th className="n">Uptime</th></tr></thead><tbody>
    {apps.map(([id, ws]) => { const u = appUsage(id, ws, active, t), status = ws.some((w) => w.id === active) ? 'Active' : ws.every((w) => w.isMinimized) ? 'Minimized' : 'Running'; return <tr key={id} tabIndex={0} aria-selected={sel === id} className={sel === id ? 'is-selected' : ''} onClick={() => setSel(id)} onDoubleClick={focus} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(id); } if (e.key === 'Delete' && sel === id) void end(); }} onContextMenu={(e) => { setSel(id); act.openMenu(e, [{ label: 'Switch to', onSelect: () => act.focusWindow(ws[0].id) }, { label: 'End task', danger: true, onSelect: () => act.closeApp(id) }], APP_META[id].name); }}><td><span className="row"><AppIcon id={id} size={22} />{APP_META[id].name}</span></td><td>{status}</td><td className="n num">{ws.length}</td><td className="n num">{u.cpu.toFixed(1)}%</td><td className="n num">{u.memory} MB</td><td className="n num">{formatDuration(Date.now() - Math.min(...ws.map((w) => w.openedAt)))}</td></tr>; })}
    {[['Aether Shell', 214, 1.1], ['Window compositor', 168, 0.9], ['Virtual filesystem', 46, 0.1]].map(([n, m, c]) => <tr key={n} className="sys"><td><span className="row"><LogoMark size={20} />{n}</span></td><td><span className="row"><ShieldCheck size={14} />Protected</span></td><td className="n">–</td><td className="n num">{c}%</td><td className="n num">{m} MB</td><td className="n">–</td></tr>)}
  </tbody></table></div><footer className="tm-foot"><span className="muted grow">CPU and memory are simulated estimates.</span><Button disabled={!chosen} onClick={focus}>Switch to</Button><Button variant="danger" disabled={!chosen} onClick={() => void end()}>End task</Button></footer></>;
}
export default function TaskManager(_: AppProps) {
  const [tab, setTab] = useState<'apps' | 'perf'>('apps');
  return <div className="taskmgr"><div className="toolbar"><Segmented tabs label="View" value={tab} onChange={setTab} options={[{ value: 'apps', label: 'Apps', icon: <ListTree size={15} /> }, { value: 'perf', label: 'Performance', icon: <Activity size={15} /> }]} /></div>{tab === 'apps' ? <Processes /> : <Performance />}</div>;
}
