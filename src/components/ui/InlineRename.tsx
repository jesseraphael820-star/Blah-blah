import { useEffect, useRef } from 'react';
import { extOf } from '@/services/filesystem';
/** Text box that replaces a label. Enter or blur commits, Escape cancels. */
export function InlineRename({ value, onDone }: { value: string; onDone: (v: string | null) => void }) {
  const ref = useRef<HTMLInputElement>(null), finished = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const ext = extOf(value);
    el.setSelectionRange(0, ext ? value.length - ext.length - 1 : value.length);
  }, [value]);
  const done = (v: string | null) => { if (!finished.current) { finished.current = true; onDone(v); } };
  return <input ref={ref} className="field rename" aria-label="New name" defaultValue={value} spellCheck={false} onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}
    onBlur={(e) => done(e.target.value.trim() || null)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') done(e.currentTarget.value.trim() || null); if (e.key === 'Escape') done(null); }} />;
}
