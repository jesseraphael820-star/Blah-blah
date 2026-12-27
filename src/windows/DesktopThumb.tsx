import { resolveBounds, workArea } from '@/app/actions';
import { useSystem } from '@/app/systemStore';
import type { VirtualDesktop } from '@/app/systemTypes';
import { AppIcon } from '@/components/icons/AppIcons';
import { useWallpaperImage } from '@/desktop/Wallpaper';

/** Miniature of a desktop drawn from real window geometry. */
export function DesktopThumb({ desktop }: { desktop: VirtualDesktop }) {
  const windows = useSystem((s) => s.windows), view = useSystem((s) => s.view), base = useSystem((s) => s.settings.wallpaper);
  const url = useWallpaperImage(desktop.wallpaper ?? base, true), area = workArea();
  return (
    <span className="desk-thumb" style={{ backgroundImage: url ? `url("${url}")` : undefined, aspectRatio: `${view.w} / ${view.h}` }}>
      {windows.filter((w) => w.desktopId === desktop.id && !w.isMinimized && !w.closing).sort((a, b) => a.zIndex - b.zIndex).map((w) => {
        const b = resolveBounds(w, area);
        return <span key={w.id} className="mini-win" style={{ left: `${(b.x / view.w) * 100}%`, top: `${(b.y / view.h) * 100}%`, width: `${(b.width / view.w) * 100}%`, height: `${(b.height / view.h) * 100}%` }}><AppIcon id={w.appId} size={15} /></span>;
      })}
    </span>
  );
}
