import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { resolveBounds, taskbarReserve, workArea, zoneBounds } from '@/app/actions';
import { useSystem } from '@/app/systemStore';
import { AppWindow } from './AppWindow';
import { layoutPreviews } from './snap';
import { TaskView } from './TaskView';

function SnapPreview() {
  const zone = useSystem((s) => s.snapPreview);
  if (!zone) return null;
  const area = workArea(), b = zone === 'max' ? { x: 8, y: 8, width: area.width - 16, height: area.height - 12 } : zoneBounds(zone, area);
  return <div className="snap-preview edge" style={{ transform: `translate(${b.x}px, ${b.y}px)`, width: b.width, height: b.height }} />;
}
/** Task View arranges the real, live windows, so previews can never go stale. */
export function WindowManager() {
  const ids = useSystem(useShallow((s) => s.windows.map((w) => w.id)));
  const overview = useSystem((s) => s.panel === 'taskview');
  const windows = useSystem((s) => (overview ? s.windows : null)), desktopId = useSystem((s) => s.activeDesktopId), view = useSystem((s) => s.view);
  const here = useMemo(() => (windows ?? []).filter((w) => w.desktopId === desktopId && !w.closing).sort((a, b) => a.openedAt - b.openedAt), [windows, desktopId]);
  const slots = useMemo(() => {
    const area = workArea(), top = 178, m = view.w < 720 ? 16 : 48;
    return layoutPreviews(here.map((w) => ({ id: w.id, ...resolveBounds(w, area) })), { x: m, y: top, width: view.w - m * 2, height: view.h - top - Math.max(24, taskbarReserve()) - 20 });
  }, [here, view]);
  return <>
    {/* One stable parent: apps must not remount when Task View opens. */}
    <div className="windows" data-overview={overview || undefined}>{ids.map((id) => <AppWindow key={id} id={id} slot={slots[id]} />)}</div>
    {overview && <TaskView windows={here} slots={slots} />}
    <SnapPreview />
  </>;
}
