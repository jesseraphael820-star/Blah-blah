import { snapWindow } from '@/app/actions';
import { useSystem } from '@/app/systemStore';
import { LAYOUTS, zoneName } from './snap';

/** Miniature layout chooser shown under the maximise button. */
export function SnapLayouts({ windowId, onDone, style }: { windowId: string; onDone: () => void; style?: React.CSSProperties }) {
  const width = useSystem((s) => s.view.w);
  return (
    <div className="snap-flyout glass" role="group" aria-label="Snap layouts" style={style} onPointerDown={(e) => e.stopPropagation()}>
      {LAYOUTS.filter((l) => width >= l.minWidth).map((l) => (
        <div key={l.id} className="snap-mini" role="group" aria-label={l.name}>
          {l.zones.map((q, i) => (
            <button key={i} type="button" aria-label={`${l.name}: ${zoneName(q)}`} style={{ left: `${q.x * 100}%`, top: `${q.y * 100}%`, width: `${q.w * 100}%`, height: `${q.h * 100}%` }} onClick={() => { snapWindow(windowId, q); onDone(); }}><i /></button>
          ))}
        </div>
      ))}
    </div>
  );
}
