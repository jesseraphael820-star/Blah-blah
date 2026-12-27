import { useSystem } from '@/app/systemStore';
import { inkOn } from '@/services/themes';
export function Avatar({ size = 32 }: { size?: number }) {
  const name = useSystem((s) => s.settings.userName), color = useSystem((s) => s.settings.avatar);
  const initials = name.trim().split(/\s+/).slice(0, 2).map((p) => [...p][0] ?? '').join('').toUpperCase() || 'U';
  return <span className="avatar" aria-hidden style={{ width: size, height: size, fontSize: size * 0.38, background: `linear-gradient(145deg, color-mix(in oklab, ${color} 82%, white), color-mix(in oklab, ${color} 82%, black))`, color: inkOn(color) }}>{initials}</span>;
}
