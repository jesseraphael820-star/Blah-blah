import { ArrowUp, Eraser, X } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import * as act from '@/app/actions';
import { getState, setState, useSystem } from '@/app/systemStore';
import type { AssistantMessage } from '@/app/systemTypes';
import { AssistantIcon } from '@/components/icons/AppIcons';
import { IconButton } from '@/components/ui';
import { CAPABILITIES, executeIntent, parseIntent } from '@/services/assistant';
import { uid } from '@/services/ids';
import { Panel } from './Panel';

const push = (m: Omit<AssistantMessage, 'id' | 'time'>) => setState((s) => ({ assistant: [...s.assistant, { ...m, id: uid('msg'), time: Date.now() }].slice(-80) }));
/** Actions that open a window would normally dismiss shell panels; keep the conversation in view. */
function answer(text: string) {
  const intent = parseIntent(text), r = executeIntent(intent);
  push({ role: 'assistant', text: r.text, ok: r.ok });
  if (!['task-view', 'lock'].includes(intent.type) && getState().view.w >= 720) act.openPanel('assistant');
}
function Body() {
  const messages = useSystem((s) => s.assistant), [text, setText] = useState(''), [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages, busy]);
  const send = (raw: string) => {
    const t = raw.trim();
    if (!t || busy) return;
    push({ role: 'user', text: t }); setText(''); setBusy(true);
    // A beat of delay so the exchange reads as a conversation; the work itself is instant and local.
    setTimeout(() => { answer(t); setBusy(false); input.current?.focus(); }, 320);
  };
  return <>
    <header className="as-head"><AssistantIcon size={26} /><div className="grow"><h2>Aether Assistant</h2><small>Runs locally with a fixed set of skills</small></div>
      <IconButton label="Clear conversation" disabled={!messages.length} onClick={() => setState({ assistant: [] })}><Eraser size={16} /></IconButton><IconButton label="Close" onClick={act.closePanel}><X size={17} /></IconButton></header>
    <div className="as-log scroll selectable" role="log" aria-label="Conversation">
      {!messages.length && <div className="as-hello"><span className="as-orb"><AssistantIcon size={76} /></span><h3>What should the desktop do?</h3><p>Ask in plain words. I can change settings, open things, set timers and make folders.</p></div>}
      {messages.map((m) => <div key={m.id} className="as-msg" data-role={m.role} data-fail={m.ok === false || undefined}><span className="sr-only">{m.role === 'user' ? 'You' : 'Assistant'}: </span>{m.text}</div>)}
      {busy && <div className="as-msg as-busy" data-role="assistant" aria-label="Working"><i /><i /><i /></div>}
      <div ref={end} />
    </div>
    <div className="as-chips" role="group" aria-label="Suggestions">{CAPABILITIES.map((c) => <button key={c} type="button" onClick={() => send(c)}>{c}</button>)}</div>
    <form className="as-form" onSubmit={(e: FormEvent) => { e.preventDefault(); send(text); }}><input ref={input} data-autofocus className="field" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask or type a command" aria-label="Message Aether Assistant" maxLength={300} /><button type="submit" className="as-send" aria-label="Send" disabled={!text.trim() || busy}><ArrowUp size={18} /></button></form>
  </>;
}
export const AssistantPanel = () => <Panel id="assistant" label="Aether Assistant" className="panel-assistant">{() => <Body />}</Panel>;
