import { Check, Pipette } from 'lucide-react';
import * as act from '@/app/actions';
import { useSystem } from '@/app/systemStore';
import type { FsNode } from '@/app/systemTypes';
import { useImageUrl } from '@/services/assets';
import { fileType, isTrashed } from '@/services/filesystem';
import { ACCENTS, inkOn, THEMES } from '@/services/themes';
import { WALLPAPERS, wallpaperThumb } from '@/services/wallpapers';

export function ThemePicker() {
  const cur = useSystem((s) => s.settings.theme), accent = useSystem((s) => s.settings.accent);
  return <div className="theme-grid" role="radiogroup" aria-label="Theme">{THEMES.map((t) => (
    <button key={t.id} type="button" role="radio" aria-checked={cur === t.id} className="theme-card" onClick={() => act.setTheme(t.id, true)}>
      <span className="theme-art" style={{ background: t.swatch[0] }}><i style={{ background: t.swatch[1] }}><b style={{ background: t.swatch[2] }} /><b style={{ background: t.swatch[2], width: '42%', opacity: .5 }} /><em style={{ background: accent }} /></i></span>
      <span className="theme-name">{t.name}{cur === t.id && <Check size={14} />}</span><small>{t.description}</small>
    </button>))}</div>;
}
export function AccentPicker() {
  const cur = useSystem((s) => s.settings.accent), custom = !ACCENTS.some((a) => a.value === cur);
  return <div className="accents" role="radiogroup" aria-label="Accent color">{ACCENTS.map((a) => (
    <button key={a.value} type="button" role="radio" aria-checked={cur === a.value} aria-label={a.name} data-tip={a.name} style={{ background: a.value, color: inkOn(a.value) }} onClick={() => act.setAccent(a.value)}>{cur === a.value && <Check size={17} strokeWidth={2.8} />}</button>))}
    <label className="accent-custom" data-on={custom || undefined} data-tip="Custom color" style={custom ? { background: cur, color: inkOn(cur) } : undefined}><Pipette size={16} /><input type="color" aria-label="Custom accent color" value={cur} onChange={(e) => act.setAccent(e.target.value)} /></label></div>;
}
function CustomWall({ node, on }: { node: FsNode; on: boolean }) { const url = useImageUrl(node); return <button type="button" role="radio" aria-checked={on} className="wall" onClick={() => act.setWallpaper(`fs:${node.id}`, true)}><span style={{ backgroundImage: url ? `url("${url}")` : undefined }}>{on && <Check size={18} />}</span><small className="truncate">{node.name}</small></button>; }
export function WallpaperGallery({ withPictures }: { withPictures?: boolean }) {
  const cur = useSystem((s) => s.settings.wallpaper), fs = useSystem((s) => s.fs);
  const mine = withPictures ? Object.values(fs).filter((n) => fileType(n) === 'image' && !n.ref?.startsWith('builtin:') && !isTrashed(fs, n.id)) : [];
  return <div className="walls" role="radiogroup" aria-label="Wallpaper">{WALLPAPERS.map((w) => <button key={w.id} type="button" role="radio" aria-checked={cur === w.id} className="wall" onClick={() => act.setWallpaper(w.id, true)}><span style={{ backgroundImage: `url("${wallpaperThumb(w.id)}")` }}>{cur === w.id && <Check size={18} />}</span><small>{w.name}</small></button>)}{mine.map((n) => <CustomWall key={n.id} node={n} on={cur === `fs:${n.id}`} />)}</div>;
}
