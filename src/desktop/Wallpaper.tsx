import { type CSSProperties, useEffect, useState } from 'react';
import { useSystem } from '@/app/systemStore';
import { useImageUrl } from '@/services/assets';
import { wallpaperById, wallpaperThumb, wallpaperUrl } from '@/services/wallpapers';

export const useActiveWallpaper = () => useSystem((s) => s.desktops.find((d) => d.id === s.activeDesktopId)?.wallpaper ?? s.settings.wallpaper);
/** Resolves a wallpaper id (built-in, or `fs:<node>` for a picture on the virtual disk) to an image URL. */
export function useWallpaperImage(id: string, thumb = false): string | null {
  const node = useSystem((s) => (id.startsWith('fs:') ? s.fs[id.slice(3)] : undefined));
  const custom = useImageUrl(node);
  if (!id.startsWith('fs:')) { const w = wallpaperById(id) ? id : 'aurora-glass'; return thumb ? wallpaperThumb(w) : wallpaperUrl(w); }
  return custom === null ? wallpaperUrl('aurora-glass') : custom ?? null;
}
/** Static artwork plus two slow light layers. Only transform and opacity animate, so it stays on the compositor. */
export function Wallpaper({ animate }: { animate: boolean }) {
  const id = useActiveWallpaper(), url = useWallpaperImage(id), def = wallpaperById(id);
  const [layers, setLayers] = useState<{ url: string; key: number }[]>([]);
  useEffect(() => {
    if (!url) return;
    let live = true;
    const img = new Image();
    const show = () => { if (live) setLayers((l) => (l.at(-1)?.url === url ? l : [...l.slice(-1), { url, key: Date.now() }])); };
    img.onload = show; img.onerror = show; img.src = url;
    return () => { live = false; };
  }, [url]);
  useEffect(() => { if (layers.length < 2) return; const t = setTimeout(() => setLayers((l) => l.slice(-1)), 900); return () => clearTimeout(t); }, [layers]);
  const [a, b] = def?.glow ?? ['#8fb7ff', '#ffffff'];
  return (
    <div className="wallpaper" aria-hidden data-animate={animate || undefined} data-tone={def?.tone ?? 'dark'} style={{ '--glow-a': a, '--glow-b': b } as CSSProperties}>
      {layers.map((l) => <div key={l.key} className="wallpaper-img" style={{ backgroundImage: `url("${l.url}")` }} />)}
      {animate && <><i className="glow a" /><i className="glow b" /></>}
    </div>
  );
}
