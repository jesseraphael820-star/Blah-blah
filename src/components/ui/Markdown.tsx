import { type ReactNode } from 'react';
/** Minimal, safe Markdown: builds React elements, never HTML strings. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`)/g).map((p, i) => p.startsWith('**') && p.length > 4 ? <strong key={i}>{p.slice(2, -2)}</strong> : p.startsWith('`') && p.length > 2 ? <code key={i}>{p.slice(1, -1)}</code> : p.startsWith('*') && p.length > 2 ? <em key={i}>{p.slice(1, -1)}</em> : p);
}
export function Markdown({ text }: { text: string }) {
  const out: ReactNode[] = [], lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], h = /^(#{1,3})\s+(.*)/.exec(l);
    if (h) { const T = (['h2', 'h3', 'h4'] as const)[h[1].length - 1]; out.push(<T key={i}>{inline(h[2])}</T>); }
    else if (/^\s*[-*]\s+/.test(l)) {
      const items: ReactNode[] = [];
      for (; i < lines.length && /^\s*[-*]\s+/.test(lines[i]); i++) { const t = lines[i].replace(/^\s*[-*]\s+/, ''), c = /^\[( |x)\]\s*(.*)/i.exec(t); items.push(c ? <li key={i} className="task"><input type="checkbox" checked={c[1] !== ' '} readOnly tabIndex={-1} aria-label={c[1] !== ' ' ? 'Done' : 'To do'} />{inline(c[2])}</li> : <li key={i}>{inline(t)}</li>); }
      i--; out.push(<ul key={`u${i}`}>{items}</ul>);
    } else if (l.trim()) {
      const para = [l];
      while (i + 1 < lines.length && lines[i + 1].trim() && !/^(#{1,3}\s|\s*[-*]\s)/.test(lines[i + 1])) para.push(lines[++i]);
      out.push(<p key={i}>{para.flatMap((x, j) => (j ? [<br key={j} />, ...inline(x)] : inline(x)))}</p>);
    }
  }
  return <div className="markdown selectable">{out}</div>;
}
