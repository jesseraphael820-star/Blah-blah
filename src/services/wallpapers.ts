export interface WallpaperDef { id: string; name: string; description: string; glow: [string, string]; tone: 'dark' | 'light' }
/** Artwork is rendered offline by scripts/render-wallpapers.mjs; `glow` tints the ambient motion layer. */
export const WALLPAPERS: WallpaperDef[] = [
  { id: 'aurora-glass', name: 'Aurora Glass', description: 'Twisting translucent ribbons of blue, teal and violet light.', glow: ['#36d6d0', '#7b5cff'], tone: 'dark' },
  { id: 'solar-horizon', name: 'Solar Horizon', description: 'A warm sun settling behind soft magenta dunes.', glow: ['#ffb36b', '#ff4f7b'], tone: 'dark' },
  { id: 'arctic-bloom', name: 'Arctic Bloom', description: 'Porcelain petals under a pale polar sky.', glow: ['#ffffff', '#a9ccf5'], tone: 'light' },
  { id: 'midnight-circuit', name: 'Midnight Circuit', description: 'Layered navy plates threaded with luminous paths.', glow: ['#2f7dff', '#2bd3e6'], tone: 'dark' },
  { id: 'emerald-wave', name: 'Emerald Wave', description: 'Liquid emerald with metallic highlights.', glow: ['#3fe0a4', '#d9c27a'], tone: 'dark' },
  { id: 'violet-nebula', name: 'Violet Nebula', description: 'Luminous clouds drifting through deep space.', glow: ['#a05cff', '#ff8fc6'], tone: 'dark' },
];
export const wallpaperById = (id: string) => WALLPAPERS.find((w) => w.id === id);
const base = import.meta.env?.BASE_URL ?? './';
export const wallpaperUrl = (id: string) => `${base}wallpapers/${id}.webp`;
export const wallpaperThumb = (id: string) => `${base}wallpapers/${id}-thumb.webp`;
