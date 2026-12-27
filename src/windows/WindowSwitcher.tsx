import { commitSwitcher } from '@/app/shortcuts';
import { setState, useSystem } from '@/app/systemStore';
import { AppIcon } from '@/components/icons/AppIcons';

export function WindowSwitcher() {
  const sw = useSystem((s) => s.switcher), windows = useSystem((s) => s.windows);
  if (!sw) return null;
  const cur = windows.find((w) => w.id === sw.ids[sw.index]);
  return (
    <div className="switcher glass" role="listbox" aria-label="Switch windows">
      <div className="switcher-row">{sw.ids.map((id, i) => { const w = windows.find((x) => x.id === id); return w && <button key={id} type="button" role="option" aria-selected={i === sw.index} aria-label={w.title} onClick={() => { setState({ switcher: { ...sw, index: i } }); commitSwitcher(); }}><AppIcon id={w.appId} size={48} /></button>; })}</div>
      <p className="truncate" aria-live="assertive">{cur?.title}</p>
    </div>
  );
}
