import type { ThemeId } from '@/app/systemTypes';

export interface ThemeDef { id: ThemeId; name: string; mode: 'dark' | 'light'; description: string; swatch: [string, string, string]; wallpaper: string }
export const THEMES: ThemeDef[] = [
  { id: 'aether-dark', name: 'Aether Dark', mode: 'dark', description: 'Deep slate glass, cool edges', swatch: ['#131a26', '#202a3a', '#e8eef7'], wallpaper: 'aurora-glass' },
  { id: 'aether-light', name: 'Aether Light', mode: 'light', description: 'Frosted white, crisp ink', swatch: ['#eef1f6', '#ffffff', '#1a2230'], wallpaper: 'arctic-bloom' },
  { id: 'midnight', name: 'Midnight', mode: 'dark', description: 'Near-black for low light', swatch: ['#06080d', '#10141d', '#dfe6f2'], wallpaper: 'midnight-circuit' },
  { id: 'arctic', name: 'Arctic', mode: 'light', description: 'Icy blue, high clarity', swatch: ['#dce9f3', '#f3f9fd', '#0f2a3d'], wallpaper: 'arctic-bloom' },
  { id: 'aurora', name: 'Aurora', mode: 'dark', description: 'Green-violet tinted glass', swatch: ['#10201f', '#25233f', '#e6f5ef'], wallpaper: 'violet-nebula' },
];
export const themeById = (id: string) => THEMES.find((t) => t.id === id) ?? THEMES[0];

export const ACCENTS = [
  { name: 'Glacier', value: '#5cc4d6' }, { name: 'Cobalt', value: '#5b8cff' }, { name: 'Iris', value: '#9a8cff' },
  { name: 'Orchid', value: '#d980c8' }, { name: 'Ember', value: '#f08a5d' }, { name: 'Citrine', value: '#e0b34a' },
  { name: 'Moss', value: '#6fbf8b' }, { name: 'Graphite', value: '#93a1b3' },
];

/** WCAG relative luminance → readable ink on top of an arbitrary accent. */
export function inkOn(hex: string): string {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const l = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  return (l + 0.05) / 0.05 > 1.05 / (l + 0.05) ? '#081018' : '#ffffff';
}
export const isHex = (s: unknown): s is string => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);
