import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import type { AppProps } from '@/app/registry';
import { setWindowTitle } from '@/app/actions';
import { useSystem } from '@/app/systemStore';
import { HOME, pathOf } from '@/services/filesystem';
import { complete, runTerminal, type TermLine } from '@/services/terminal';

export default function Terminal({ win }: AppProps) {
  const fs = useSystem((s) => s.fs);
  const [cwd, setCwd] = useState(fs[win.params.folderId ?? ''] ? win.params.folderId! : HOME), [input, setInput] = useState(''), [history, setHistory] = useState<string[]>([]), cursor = useRef(-1), draft = useRef('');
  const [lines, setLines] = useState<TermLine[]>([{ kind: 'accent', text: 'Aether Terminal' }, { kind: 'out', text: 'Simulated shell for the Windows 13 concept. Type help to begin.' }, { kind: 'out', text: '' }]);
  const box = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null);
  const prompt = `${pathOf(fs, fs[cwd] ? cwd : HOME)}>`;
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [lines]);
  useEffect(() => { setWindowTitle(win.id, `Terminal - ${fs[cwd]?.name ?? 'User'}`); }, [win.id, cwd, fs]);
  const submit = () => {
    const h = input.trim() ? [...history, input.trim()].slice(-100) : history;
    const r = runTerminal(input, cwd, h);
    setHistory(h); cursor.current = -1; setInput(''); setCwd(r.cwd);
    setLines((l) => (r.clear ? [] : [...l, { kind: 'in' as const, text: `${prompt} ${input}` }, ...r.lines].slice(-800)));
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') submit();
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (!history.length) return;
      if (cursor.current < 0) draft.current = input;
      const up = e.key === 'ArrowUp', c = cursor.current < 0 ? (up ? history.length - 1 : -1) : cursor.current + (up ? -1 : 1);
      if (c >= history.length || c === -1 && !up) { cursor.current = -1; setInput(draft.current); } else { cursor.current = Math.max(0, c); setInput(history[cursor.current]); }
    } else if (e.key === 'Tab' && input) { e.preventDefault(); const c = complete(input, cwd); if (c) setInput(c); }
    else if (e.ctrlKey && e.key.toLowerCase() === 'l') { e.preventDefault(); setLines([]); }
    else if (e.ctrlKey && e.key.toLowerCase() === 'c' && !window.getSelection()?.toString() && field.current?.selectionStart === field.current?.selectionEnd) { setLines((l) => [...l, { kind: 'in', text: `${prompt} ${input}^C` }]); setInput(''); }
  };
  return (
    <div className="terminal scroll" ref={box} onClick={() => { if (!window.getSelection()?.toString()) field.current?.focus(); }}>
      <div role="log" aria-label="Terminal output" className="selectable">{lines.map((l, i) => <pre key={i} data-kind={l.kind}>{l.text || ' '}</pre>)}</div>
      <label className="term-line"><span>{prompt}</span><input ref={field} data-autofocus value={input} aria-label="Command" autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => setInput(e.target.value)} onKeyDown={onKey} /></label>
    </div>
  );
}
