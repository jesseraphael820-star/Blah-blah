import { lookup as dnsLookup } from 'node:dns';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import https from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import type { Plugin } from 'vite';

/**
 * Lets the Browser app read public web pages. A web page can't do this itself, so the local dev/preview server does.
 * It is read-only: GET, no cookies, no credentials, size and time limits, and never an address on the private network.
 * It reports whether a site allows framing; it does not strip or work around that choice.
 */
export interface WebPage { url: string; status: number; framable: boolean; html: string | null; type: string }
const MAX_BYTES = 4_000_000, TIMEOUT = 12_000, MAX_REDIRECTS = 6;

const blocked = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as const) blocked.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [['::', 128], ['::1', 128], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) blocked.addSubnet(net, bits, 'ipv6');
export const isPrivate = (ip: string): boolean => blocked.check(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4');

class Refused extends Error {}
export function assertPublic(u: URL, allowLocal = false): void {
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Refused('Only http and https addresses can be opened.');
  if (u.username || u.password) throw new Refused('Addresses containing a password are not opened.');
  if (allowLocal) return;
  if (u.port) throw new Refused('Only the standard web ports are allowed.');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) ? isPrivate(host) : host === 'localhost' || host.endsWith('.localhost') || !host.includes('.')) throw new Refused('That address is on your private network.');
}
/** Checks the address actually being connected to, so a public name can't point somewhere private. */
const safeLookup: LookupFunction = (host, options, cb) => dnsLookup(host, { ...options, all: true }, (err, list) => {
  if (err) return cb(err, '', 4);
  if (list.some((a) => isPrivate(a.address))) return cb(new Refused('That address is on your private network.'), '', 4);
  if (options.all) return (cb as (e: null, l: typeof list) => void)(null, list);
  cb(null, list[0].address, list[0].family);
});

/** Absent or wide-open rules mean the site can be framed. Anything narrower is a no. */
export function allowsFraming(headers: Record<string, string | string[] | undefined>): boolean {
  const one = (k: string) => ([] as string[]).concat(headers[k] ?? []).join(',');
  const rules = one('content-security-policy').split(/[;,]/).map((d) => d.trim().split(/\s+/)).filter((d) => d[0]?.toLowerCase() === 'frame-ancestors');
  // Per the CSP specification, frame-ancestors overrides X-Frame-Options.
  if (rules.length) return rules.every((r) => r.slice(1).includes('*'));
  return !one('x-frame-options').trim();
}
function decode(buf: Buffer, type: string): string {
  const charset = /charset=["']?([\w-]+)/i.exec(type)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(buf.subarray(0, 2048).toString('latin1'))?.[1] ?? 'utf-8';
  try { return new TextDecoder(charset).decode(buf); } catch { return buf.toString('utf8'); }
}
function get(u: URL, signal: AbortSignal, allowLocal: boolean): Promise<{ res: IncomingMessage; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const req = (u.protocol === 'https:' ? https : http).get(u, {
      signal, ...(allowLocal ? {} : { lookup: safeLookup }),
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; AetherBrowser/1.0)', accept: 'text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.5', 'accept-language': 'en,*;q=0.5', 'accept-encoding': 'identity' },
    }, (res) => {
      const text = /^(text\/|application\/xhtml)/i.test(res.headers['content-type'] ?? 'text/html');
      if (!text || (res.statusCode! >= 300 && res.statusCode! < 400 && res.headers.location)) { res.destroy(); resolve({ res, body: Buffer.alloc(0) }); return; }
      const parts: Buffer[] = []; let size = 0;
      res.on('data', (c: Buffer) => { parts.push(c); size += c.length; if (size > MAX_BYTES) { res.destroy(); resolve({ res, body: Buffer.concat(parts) }); } });
      res.on('end', () => resolve({ res, body: Buffer.concat(parts) })); res.on('error', reject);
    });
    req.on('error', reject);
  });
}
export async function readPage(address: string, allowLocal = false): Promise<WebPage> {
  const signal = AbortSignal.timeout(TIMEOUT);
  let u: URL;
  try { u = new URL(address); } catch { throw new Refused('That isn’t a valid address.'); }
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    assertPublic(u, allowLocal);
    const { res, body } = await get(u, signal, allowLocal), status = res.statusCode ?? 0;
    if (status >= 300 && status < 400 && res.headers.location) { u = new URL(res.headers.location, u); continue; }
    const type = res.headers['content-type'] ?? 'text/html', html = body.length ? decode(body, type) : null;
    return { url: u.href, status, framable: allowsFraming(res.headers), type: type.split(';')[0].trim(), html };
  }
  throw new Refused('That site keeps redirecting.');
}

const explain = (e: NodeJS.ErrnoException): string => {
  if (e instanceof Refused) return e.message;
  if (e.name === 'TimeoutError' || e.name === 'AbortError') return 'The site took too long to answer.';
  if (e.code === 'ENOTFOUND' || e.code === 'EAI_AGAIN') return 'No site was found at that address.';
  if (e.code === 'ECONNREFUSED') return 'The site refused the connection.';
  if (/CERT|SSL|TLS/.test(e.code ?? '')) return 'The site’s security certificate could not be verified.';
  return 'The site could not be reached.';
};
function handler(req: IncomingMessage, res: ServerResponse, next: () => void): void {
  const at = new URL(req.url ?? '/', 'http://local');
  if (at.pathname !== '/__web') return next();
  const send = (code: number, body: unknown) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(JSON.stringify(body)); };
  // Only this app may ask: other sites can't send the custom header, and a rebound domain name fails the host check.
  const host = (req.headers.host ?? '').replace(/:\d+$/, '').replace(/^\[|\]$/g, ''), site = req.headers['sec-fetch-site'];
  if (req.method !== 'GET' || req.headers['x-aether'] !== '1' || (site && site !== 'same-origin') || !(host === 'localhost' || isIP(host))) return send(403, { error: 'Not allowed.' });
  readPage(at.searchParams.get('url') ?? '', process.env.AETHER_WEB_ALLOW_LOCAL === '1').then((p) => send(200, p), (e: NodeJS.ErrnoException) => send(200, { error: explain(e) }));
}
export const webGateway = (): Plugin => ({
  name: 'aether-web-gateway',
  configureServer: (s) => { s.middlewares.use(handler); },
  configurePreviewServer: (s) => { s.middlewares.use(handler); },
});
