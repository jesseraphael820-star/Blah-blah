import { BookOpen, ExternalLink, Globe, Radio, Search } from 'lucide-react';
import { createElement, type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { focusWindow } from '@/app/actions';
import { Button } from '@/components/ui';
import { type Loaded, loadPage, resolveLink } from '@/services/web';

type Go = (url: string) => void;
/** Everything else is unwrapped to its contents (div, span, custom elements) or dropped (SKIP). */
const KEEP = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'blockquote', 'pre', 'code', 'kbd', 'samp', 'em', 'i', 'strong', 'b', 'small', 'sub', 'sup', 'mark', 'del', 's', 'figure', 'figcaption', 'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td']);
const SKIP = new Set(['script', 'style', 'noscript', 'template', 'svg', 'math', 'iframe', 'object', 'embed', 'canvas', 'video', 'audio', 'link', 'meta', 'button', 'select', 'textarea', 'dialog', 'head']);
const BLOCK = new Set(['div', 'section', 'article', 'main', 'header', 'footer', 'nav', 'aside', 'center', 'details', 'summary', 'address', 'hgroup', 'fieldset']);

function ReaderForm({ form, base, go }: { form: Element; base: string; go: Go }) {
  const fields = [...form.querySelectorAll('input')].filter((i) => i.getAttribute('name') && /^(text|search|hidden|)$/i.test(i.getAttribute('type') ?? ''));
  const visible = fields.filter((i) => i.getAttribute('type')?.toLowerCase() !== 'hidden');
  const [values, set] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((i) => [i.getAttribute('name')!, i.getAttribute('value') ?? ''])));
  const target = resolveLink(form.getAttribute('action') || base, base);
  // Only simple searches: nothing that posts, and never a password field.
  if (!target || !visible.length || /post/i.test(form.getAttribute('method') ?? '') || form.querySelector('input[type=password i]')) return null;
  const submit = (e: FormEvent) => { e.preventDefault(); const u = new URL(target); u.search = new URLSearchParams(values).toString(); go(u.href); };
  return <form className="rd-form" onSubmit={submit}>{visible.map((i) => { const n = i.getAttribute('name')!; return <input key={n} value={values[n]} placeholder={i.getAttribute('placeholder') ?? ''} aria-label={i.getAttribute('aria-label') ?? i.getAttribute('placeholder') ?? n} onChange={(e) => set({ ...values, [n]: e.target.value })} />; })}<Button type="submit"><Search size={14} />Search</Button></form>;
}
/** Rebuilds a page from an allowlist of elements. No markup, script, style or attribute from the site is passed through. */
function convert(node: Node, base: string, go: Go, key: number, depth = 0): ReactNode {
  if (node.nodeType === 3) return node.textContent;
  if (node.nodeType !== 1 || depth > 120) return null;
  const el = node as Element, tag = el.localName;
  if (SKIP.has(tag) || el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true' || /display:\s*none/i.test(el.getAttribute('style') ?? '')) return null;
  if (tag === 'form') return [<ReaderForm key={`f${key}`} form={el} base={base} go={go} />, ...kids(el, base, go, depth)];
  if (tag === 'br' || tag === 'hr') return createElement(tag, { key });
  if (tag === 'img') {
    const src = resolveLink(el.getAttribute('src')?.replace(/^data:.*/, '') || el.getAttribute('data-src') || '', base), w = Number(el.getAttribute('width'));
    return !src || src === base || (w > 0 && w < 12) ? null : <img key={key} src={src} alt={el.getAttribute('alt') ?? ''} width={w || undefined} loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.hidden = true; }} />;
  }
  const inner = kids(el, base, go, depth);
  if (tag === 'a') {
    const raw = el.getAttribute('href') ?? '', to = raw && !raw.startsWith('#') ? resolveLink(raw, base) : null;
    return to ? <a key={key} href={to} target="_blank" rel="noreferrer noopener" onClick={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); go(to); }}>{inner}</a> : <span key={key}>{inner}</span>;
  }
  if (tag === 'table') return <div key={key} className="rd-table"><table>{inner}</table></div>;
  if (/^(table|thead|tbody|tfoot|tr)$/.test(tag)) return createElement(tag, { key }, inner.filter((c) => typeof c !== 'string'));
  if (KEEP.has(tag)) return createElement(tag === 'p' ? 'div' : tag, { key, className: tag === 'p' ? 'rd-p' : undefined, ...(tag === 'td' || tag === 'th' ? { colSpan: Number(el.getAttribute('colspan')) || undefined } : {}) }, inner);
  return BLOCK.has(tag) ? <div key={key}>{inner}</div> : <span key={key}>{inner}</span>;
}
const kids = (el: Element, base: string, go: Go, depth: number): ReactNode[] => [...el.childNodes].map((c, i) => convert(c, base, go, i, depth + 1));

function Reader({ html, type, base, go }: { html: string; type: string; base: string; go: Go }) {
  const { content, thin } = useMemo(() => {
    if (type === 'text/plain') return { content: <pre>{html}</pre>, thin: false };
    const doc = new DOMParser().parseFromString(html, 'text/html'), href = doc.querySelector('base')?.getAttribute('href'), from = (href && resolveLink(href, base)) || base;
    const main = [...doc.querySelectorAll('main, [role=main], article')].find((e) => (e.textContent ?? '').trim().length > 400) ?? doc.body;
    const copy = main.cloneNode(true) as Element;
    copy.querySelectorAll([...SKIP].join()).forEach((e) => e.remove());
    return { content: kids(main, from, go, 0), thin: (copy.textContent ?? '').trim().length < 60 };
  }, [html, type, base]); // eslint-disable-line react-hooks/exhaustive-deps
  if (thin) return <div className="br-ext"><Globe size={52} strokeWidth={1.2} /><h1>There’s nothing to read here</h1><p>This site builds its pages with scripts, so it only works in a real browser tab.</p></div>;
  return <article className="page reader selectable">{content}</article>;
}

const External = ({ url, primary }: { url: string; primary?: boolean }) => <a className={`btn${primary ? ' primary' : ''}`} href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} />Open in a real tab</a>;
const Notice = ({ title, url, children }: { title: string; url: string; children: ReactNode }) => <div className="br-ext"><Globe size={52} strokeWidth={1.2} /><h1>{title}</h1><p>{children}</p><p className="br-url selectable">{url}</p><External url={url} primary /></div>;

export function WebView({ url, winId, go, onTitle }: { url: string; winId: string; go: Go; onTitle: (url: string, title: string) => void }) {
  const [got, setGot] = useState<Loaded | null>(null), [reader, setReader] = useState(false), [cut, setCut] = useState(false), frame = useRef<HTMLIFrameElement>(null);
  const own = new URL(url).origin === location.origin;
  useEffect(() => {
    if (own) return;
    const c = new AbortController();
    loadPage(url, c.signal).then((r) => {
      if (c.signal.aborted) return;
      setGot(r);
      const t = r.kind === 'page' && r.page.html && r.page.type !== 'text/plain' ? new DOMParser().parseFromString(r.page.html, 'text/html').title.trim() : '';
      if (t) onTitle(url, t.slice(0, 120));
    }, () => undefined);
    return () => c.abort();
  }, [url, own]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // The page hosting this desktop may itself forbid frames. That is the one refusal a page can observe.
    const onCsp = (e: SecurityPolicyViolationEvent) => { if (/^(frame|child|default)-src/.test(e.effectiveDirective)) setCut(true); };
    // Clicks inside a frame never reach this document; losing focus to it is the signal that the window was used.
    const onBlur = () => { if (frame.current && document.activeElement === frame.current) focusWindow(winId); };
    document.addEventListener('securitypolicyviolation', onCsp); window.addEventListener('blur', onBlur);
    return () => { document.removeEventListener('securitypolicyviolation', onCsp); window.removeEventListener('blur', onBlur); };
  }, [winId]);

  if (own) return <Notice title="You’re already here" url={url}>That address is this desktop. It can’t be opened inside itself.</Notice>;
  if (cut) return <Notice title="This copy can’t show websites" url={url}>The page hosting this desktop blocks other sites. Run the project on your computer to browse from here.</Notice>;
  if (!got) return <div className="br-load" role="status"><span />Opening {new URL(url).hostname}…</div>;
  if (got.kind === 'error') return <Notice title="That page didn’t open" url={url}>{got.message}</Notice>;
  const page = got.kind === 'page' ? got.page : null, live = page ? page.framable && page.type !== 'application/pdf' : true, readable = !!page?.html;
  const showReader = readable && (reader || !live);
  if (!live && !readable) return <Notice title="This can’t be shown here" url={url}>{page!.type === 'application/pdf' ? 'PDF files open in a real tab.' : 'The site doesn’t allow being shown inside another page.'}</Notice>;
  return (
    <div className="br-web">
      <div className="br-mode">{showReader ? <BookOpen size={14} /> : <Radio size={14} />}<span className="grow truncate">{showReader ? (live ? 'Reader view' : 'Reader view. This site doesn’t allow being shown live here.') : page ? 'Live site. The address bar can’t follow links you click inside it.' : 'Live site. If it stays blank, it refuses to be shown here.'}</span>
        {live && readable && <button type="button" className="link" onClick={() => setReader(!reader)}>{reader ? 'Show live site' : 'Reader view'}</button>}<a className="link" href={url} target="_blank" rel="noopener noreferrer">Open in a real tab</a></div>
      {showReader ? <div className="br-read scroll"><Reader html={page!.html!} type={page!.type} base={page!.url} go={go} /></div>
        // Isolated: no access to this desktop, its storage or the tab it runs in. Its own origin is kept so sites work normally.
        : <iframe ref={frame} title={url} src={url} sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" />}
    </div>
  );
}
