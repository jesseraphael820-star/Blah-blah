import { Bold, CheckSquare, Eye, FileText, Heading2, Italic, List, PanelLeft, PenLine, Plus, Save, Trash2 } from 'lucide-react';
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import * as act from '@/app/actions';
import type { AppProps } from '@/app/registry';
import { getState, useSystem } from '@/app/systemStore';
import type { Note } from '@/app/systemTypes';
import { Button, Empty, IconButton, SearchField } from '@/components/ui';
import { Markdown } from '@/components/ui/Markdown';
import { DOCUMENTS, isTrashed } from '@/services/filesystem';
import { formatDateTime, plural, relativeTime } from '@/services/format';

/** One editor for two kinds of document: notes, and text files on the virtual disk. */
export default function Notes({ win }: AppProps) {
  const notes = useSystem((s) => s.notes), fs = useSystem((s) => s.fs);
  const { noteId, fileId } = win.params;
  const file = fileId && fs[fileId] && !isTrashed(fs, fileId) ? fs[fileId] : null;
  const note: Note | null = file ? null : notes.find((n) => n.id === noteId) ?? (noteId || fileId ? null : notes[0]) ?? null;
  const [q, setQ] = useState(''), [preview, setPreview] = useState(false), [drawer, setDrawer] = useState(false), [saved, setSaved] = useState(true);
  const area = useRef<HTMLTextAreaElement>(null);
  const list = useMemo(() => { const t = q.trim().toLowerCase(); return [...notes].filter((n) => !t || n.title.toLowerCase().includes(t) || n.body.toLowerCase().includes(t)).sort((a, b) => b.modified - a.modified); }, [notes, q]);
  const title = file?.name ?? note?.title ?? 'Notes', body = file ? file.content ?? '' : note?.body ?? '', modified = file?.modified ?? note?.modified ?? 0;
  useEffect(() => { act.setWindowTitle(win.id, title === 'Notes' ? title : `${title || 'Untitled note'} - Notes`); }, [win.id, title]);
  useEffect(() => { if (saved) return; const t = setTimeout(() => setSaved(true), 500); return () => clearTimeout(t); }, [saved, body]);
  const pick = (id: string) => { act.setWindowParams(win.id, { noteId: id, fileId: '' }); setDrawer(false); };
  const setBody = (v: string) => { setSaved(false); if (file) act.writeText(file.id, v); else if (note) act.updateNote(note.id, { body: v }); };
  const create = () => { const n = act.createNote(); pick(n.id); setPreview(false); setQ(''); requestAnimationFrame(() => area.current?.focus()); };
  const remove = async (n: Note) => { if (await act.confirmDialog({ title: `Delete “${n.title || 'Untitled note'}”?`, body: 'Notes don’t go to the Recycle Bin, so this can’t be undone.', confirmLabel: 'Delete note', danger: true })) { act.deleteNote(n.id); if (n.id === note?.id) act.setWindowParams(win.id, { noteId: '', fileId: '' }); } };
  // Everything autosaves; this confirms it, and exports a note as a file when asked from the toolbar.
  const save = () => { setSaved(true); act.showNotification({ title: file ? 'File saved' : 'Note saved', body: title || 'Untitled note', source: 'notes' }); };
  const exportFile = () => { if (!note) return; act.createFile(DOCUMENTS, { name: `${(note.title || 'Untitled note').replace(/[\\/:*?"<>|]/g, ' ').replace(/\.+$/, '').trim().slice(0, 80) || 'Note'}.txt`, content: note.body }); };
  const wrap = (before: string, after = before, line = false) => {
    const el = area.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    const from = line ? body.lastIndexOf('\n', a - 1) + 1 : a, sel = body.slice(from, b);
    const text = line ? sel.split('\n').map((l) => before + l).join('\n') : before + (sel || 'text') + after;
    el.focus(); el.setSelectionRange(from, b);
    // execCommand keeps the browser's own undo stack intact; fall back to a plain state update.
    if (!document.execCommand('insertText', false, text)) setBody(body.slice(0, from) + text + body.slice(b));
  };
  const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) { const k = e.key.toLowerCase(); if (k === 's') { e.preventDefault(); save(); } if (k === 'b' && !preview) { e.preventDefault(); wrap('**'); } if (k === 'i' && !preview) { e.preventDefault(); wrap('*'); } } };
  const words = body.trim() ? body.trim().split(/\s+/).length : 0;
  return (
    <div className="app-split notes" data-drawer={drawer || undefined} onKeyDown={onKey}>
      <aside className="sidebar">
        <div className="side-top"><SearchField value={q} onChange={setQ} placeholder="Search notes" /><IconButton label="New note" onClick={create}><Plus size={18} /></IconButton></div>
        <div className="note-list scroll">
          {file && <><h3>Open file</h3><button type="button" className="note-row is-selected" aria-current><strong className="truncate"><FileText size={13} /> {file.name}</strong><small className="truncate">{fs[file.parentId!]?.name}</small></button><h3>Notes</h3></>}
          {list.map((n) => <button key={n.id} type="button" className={`note-row ${n.id === note?.id ? 'is-selected' : ''}`} aria-current={n.id === note?.id || undefined} onClick={() => pick(n.id)} onContextMenu={(e) => act.openMenu(e, [{ label: 'Open in new window', onSelect: () => { act.openApp('notes', { noteId: n.id }, { newWindow: true }); } }, { label: 'Delete', danger: true, onSelect: () => void remove(n) }], n.title)}><strong className="truncate">{n.title || 'Untitled note'}</strong><small className="truncate">{relativeTime(n.modified)} · {n.body.replace(/[#*`]/g, '').trim().split('\n')[0] || 'Empty'}</small></button>)}
          {!list.length && <p className="muted hint">{q ? 'No notes match that search.' : 'No notes yet.'}</p>}
        </div>
      </aside>
      {drawer && <div className="drawer-scrim" onClick={() => setDrawer(false)} />}
      <section className="pane">
        {file || note ? <>
          <div className="toolbar"><IconButton className="drawer-btn" label="Show notes" onClick={() => setDrawer(true)}><PanelLeft size={17} /></IconButton>
            {!preview && <><IconButton label="Bold (Ctrl + B)" onClick={() => wrap('**')}><Bold size={16} /></IconButton><IconButton label="Italic (Ctrl + I)" onClick={() => wrap('*')}><Italic size={16} /></IconButton><IconButton label="Heading" onClick={() => wrap('## ', '', true)}><Heading2 size={17} /></IconButton><IconButton label="List" onClick={() => wrap('- ', '', true)}><List size={17} /></IconButton><IconButton label="Checklist" onClick={() => wrap('- [ ] ', '', true)}><CheckSquare size={16} /></IconButton></>}
            <span className="grow" /><Button variant="ghost" onClick={() => setPreview(!preview)}>{preview ? <PenLine size={15} /> : <Eye size={15} />}{preview ? 'Edit' : 'Preview'}</Button>
            {note && <IconButton label="Save a copy to Documents" onClick={exportFile}><Save size={16} /></IconButton>}{note && <IconButton label="Delete note" onClick={() => void remove(note)}><Trash2 size={16} /></IconButton>}</div>
          <div className="note-doc scroll">
            {note ? <input className="note-title" aria-label="Title" placeholder="Untitled note" value={note.title} maxLength={120} onChange={(e) => { setSaved(false); act.updateNote(note.id, { title: e.target.value }); }} onKeyDown={(e) => { if (e.key === 'Enter') area.current?.focus(); }} /> : <button type="button" className="note-title" data-tip="Rename file" onClick={() => void act.promptRename(file!.id)}>{file!.name}</button>}
            {preview ? <Markdown text={body || '*Nothing to preview yet.*'} /> : <textarea ref={area} data-autofocus aria-label="Note text" placeholder="Start writing" value={body} spellCheck={false} onChange={(e) => setBody(e.target.value)} />}
          </div>
          <footer className="statusbar num"><span>{plural(words, 'word')}</span><span>{plural(body.length, 'character')}</span><span className="grow" /><span className="truncate">Edited {formatDateTime(modified)}</span><span>{getState().storageOk ? (saved ? 'Saved' : 'Saving…') : 'Not saved: storage unavailable'}</span></footer>
        </> : <Empty art="note" title={fileId ? 'That file is gone' : 'No note selected'} action={<Button variant="primary" onClick={create}><Plus size={15} />New note</Button>}>{fileId ? 'It was deleted or moved to the Recycle Bin.' : 'Create one and it saves as you type.'}</Empty>}
      </section>
    </div>
  );
}
