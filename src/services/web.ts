/** Client side of the Browser's web access. See server/webGateway.ts for the other half. */
export interface WebPage { url: string; status: number; framable: boolean; html: string | null; type: string }
export type Loaded = { kind: 'page'; page: WebPage } | { kind: 'error'; message: string } | { kind: 'no-gateway' };

/** Asks the local server for a page. On static hosting there is no such server, which is a normal, reported outcome. */
export async function loadPage(url: string, signal: AbortSignal): Promise<Loaded> {
  try {
    const r = await fetch(`./__web?url=${encodeURIComponent(url)}`, { signal, headers: { 'x-aether': '1' } });
    if (!r.headers.get('content-type')?.includes('application/json')) return { kind: 'no-gateway' };
    const d = (await r.json()) as WebPage & { error?: string };
    return typeof d.error === 'string' ? { kind: 'error', message: d.error } : { kind: 'page', page: d };
  } catch (e) {
    if (signal.aborted) throw e;
    return { kind: 'no-gateway' };
  }
}

/** Resolves a link found on a page. Only http(s) survives; search redirect links are unwrapped to their target. */
export function resolveLink(href: string, base: string): string | null {
  try {
    const u = new URL(href, base), target = /(^|\.)duckduckgo\.com$/.test(u.hostname) && u.pathname === '/l/' ? u.searchParams.get('uddg') : null;
    const out = target ? new URL(target) : u;
    return out.protocol === 'http:' || out.protocol === 'https:' ? out.href : null;
  } catch { return null; }
}

export interface WebHit { title: string; url: string; snippet: string }
const plain = (html: string) => new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';
/** Wikipedia's public search API permits calls from any web page and needs no key. */
export async function searchWikipedia(q: string, signal: AbortSignal): Promise<WebHit[]> {
  const lang = /^[a-z]{2,3}/.exec(navigator.language)?.[0] ?? 'en';
  const ask = async (l: string): Promise<WebHit[]> => {
    const r = await fetch(`https://${l}.wikipedia.org/w/api.php?action=query&list=search&srlimit=8&format=json&origin=*&srsearch=${encodeURIComponent(q)}`, { signal });
    if (!r.ok) throw new Error(`Search failed (${r.status})`);
    const d = (await r.json()) as { query?: { search?: { title: string; snippet: string }[] } };
    return (d.query?.search ?? []).map((h) => ({ title: h.title, url: `https://${l}.wikipedia.org/wiki/${encodeURIComponent(h.title.replace(/ /g, '_'))}`, snippet: plain(h.snippet) }));
  };
  // Busy moments answer with a refusal the browser hides from us. One polite retry covers them.
  const patient = (l: string) => ask(l).catch(async (e: unknown) => { if (signal.aborted) throw e; await new Promise((r) => setTimeout(r, 1500)); return ask(l); });
  const hits = await patient(lang);
  return hits.length || lang === 'en' ? hits : patient('en');
}
