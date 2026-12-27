import { type FormEvent, useState } from 'react';
import { type DialogState, useSystem } from '@/app/systemStore';
import { Button, useFocusTrap } from '@/components/ui';

function Dialog({ d }: { d: DialogState }) {
  const ref = useFocusTrap(true, d.danger ? '.btn.cancel' : 'input, .btn.primary');
  const [value, setValue] = useState(d.input?.value ?? ''), [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent) => { e.preventDefault(); if (d.input) { const err = !value.trim() ? 'Enter a value.' : d.input.validate?.(value) ?? null; if (err) { setError(err); return; } d.resolve(value.trim()); } else d.resolve(true); };
  return (
    <div className="scrim" data-dialog onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); d.resolve(null); } }}>
      <div ref={ref} className="dialog glass" role={d.danger ? 'alertdialog' : 'dialog'} aria-modal aria-labelledby={`${d.id}-t`} aria-describedby={d.body ? `${d.id}-b` : undefined} tabIndex={-1}>
        <form onSubmit={submit}>
          <h2 id={`${d.id}-t`}>{d.title}</h2>
          {d.body && <div id={`${d.id}-b`} className="dialog-body selectable">{d.body}</div>}
          {d.input && <label className="dialog-field"><span>{d.input.label}</span><input className="field" value={value} aria-invalid={!!error} spellCheck={false} onFocus={(e) => e.target.select()} onChange={(e) => { setValue(e.target.value); setError(null); }} />{error && <span className="field-error" role="alert">{error}</span>}</label>}
          <div className="dialog-actions">{d.cancelLabel && <Button className="cancel" onClick={() => d.resolve(null)}>{d.cancelLabel}</Button>}<Button type="submit" variant={d.danger ? 'danger' : 'primary'}>{d.confirmLabel}</Button></div>
        </form>
      </div>
    </div>
  );
}
export function Dialogs() { const list = useSystem((s) => s.dialogs); return <>{list.map((d) => <Dialog key={d.id} d={d} />)}</>; }
