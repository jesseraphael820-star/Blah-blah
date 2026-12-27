import { beforeEach, describe, expect, it } from 'vitest';
import { createPersistent, getState, resetState, setState } from '@/app/systemStore';
import { executeIntent, parseDuration, parseIntent } from './assistant';
import { type CalcKey, evaluate, initialCalc, press } from './calculator';
import { DOCUMENTS, findChild, HOME } from './filesystem';
import { formatDuration, monthGrid } from './format';
import { PAGES, parseAddress, searchPages } from './pages';
import { parsePayload } from './persistence';
import { search } from './search';
import { complete, runTerminal, tokenize } from './terminal';
import { inkOn, THEMES } from './themes';
import { resolveLink } from './web';
import { computeFit } from './viewport';

beforeEach(() => { resetState(); setState({ phase: 'desktop' }); });

describe('calculator', () => {
  const type = (s: string) => [...s].reduce((st, c) => press(st, (/\d/.test(c) ? { t: 'digit', d: c } : c === '.' ? { t: 'dot' } : c === '=' ? { t: 'equals' } : { t: 'op', op: c }) as CalcKey), initialCalc);
  it.each([['2+3=', '5'], ['0.1+0.2=', '0.3'], ['7-10=', '-3'], ['6×7=', '42'], ['9÷4=', '2.25'], ['2+3×4=', '20'], ['5+==', '15']])('%s gives %s', (k, r) => expect(type(k).display).toBe(r));
  it('reports division by zero and recovers', () => { const s = type('8÷0='); expect(s.error).toBeTruthy(); expect(press(s, { t: 'digit', d: '4' } as CalcKey)).toMatchObject({ display: '4', error: null }); });
  it('evaluates text without executing it', () => { expect(evaluate('(2 + 3) * 4')).toBe('20'); expect(evaluate('alert(1)')).toBeNull(); expect(evaluate('2 +')).toBeNull(); expect(evaluate('constructor')).toBeNull(); });
});

describe('assistant', () => {
  it.each([
    ['open settings', { type: 'open-app', appId: 'settings' }], ['Change the theme to dark', { type: 'theme', id: 'aether-dark' }], ['Set a timer for five minutes', { type: 'timer', ms: 300_000 }],
    ['Turn on focus mode', { type: 'toggle', what: 'focus', on: true }], ['turn off wifi', { type: 'toggle', what: 'wifi', on: false }], ['Change the wallpaper to Solar Horizon', { type: 'wallpaper', id: 'solar-horizon' }],
    ['show my files', { type: 'files' }], ['please write me a poem', { type: 'unknown' }],
  ])('%s', (t, want) => expect(parseIntent(t)).toMatchObject(want));
  it('creates the folder it says it created', () => { const r = executeIntent(parseIntent('Create a folder called Projects')); expect(r.ok).toBe(true); expect(Object.values(getState().fs).some((n) => n.name === 'Projects')).toBe(true); });
  it('admits what it can’t do', () => expect(executeIntent({ type: 'unknown' }).ok).toBe(false));
  it('parses durations', () => { expect(parseDuration('1 hour 30 minutes')).toBe(5_400_000); expect(parseDuration('90s')).toBe(90_000); expect(parseDuration('soon')).toBeNull(); });
});

describe('terminal', () => {
  it('works on the virtual disk', () => {
    runTerminal('mkdir "My Work"', DOCUMENTS, []); const d = findChild(getState().fs, DOCUMENTS, 'My Work')!;
    expect(runTerminal('cd "My Work"', DOCUMENTS, []).cwd).toBe(d.id);
    runTerminal('echo hello > a.txt', d.id, []); expect(runTerminal('cat a.txt', d.id, []).lines[0].text).toBe('hello');
    runTerminal('rm a.txt', d.id, []); expect(findChild(getState().fs, d.id, 'a.txt')).toBeFalsy();
  });
  it('rejects unknown commands and shares system actions', () => { expect(runTerminal('sudo rm -rf /', HOME, []).lines[0].kind).toBe('err'); runTerminal('theme arctic', HOME, []); expect(getState().settings.theme).toBe('arctic'); });
  it('tokenises quotes and completes names', () => { expect(tokenize('cd "a b" c')).toEqual(['cd', 'a b', 'c']); expect(complete('cd Docu', HOME)).toContain('Documents'); });
});

describe('persistence', () => {
  const wrap = (data: unknown, version = 2) => JSON.stringify({ version, data });
  it('round-trips state', () => { const s = createPersistent(); s.settings.theme = 'arctic'; s.device.network = null; const r = parsePayload(wrap(s)); expect(r.issue).toBeNull(); expect(r.state.settings.theme).toBe('arctic'); expect(r.state.device.network).toBeNull(); });
  it.each(['{oops', '[]', '{"version":2}', '"x"'])('falls back to defaults for %s', (t) => { const r = parsePayload(t); expect(r.issue).toBe('corrupt'); expect(r.state.desktops.length).toBeGreaterThan(0); });
  it('repairs bad fields and list entries but keeps good ones', () => {
    const r = parsePayload(wrap({ settings: { theme: 'nope', accent: 'url(x)', volume: '9', userName: 'Kit' }, notes: [null, { id: 'a' }, { id: 'n', title: 'ok', body: '', modified: 1 }], fs: { c: 4 }, windows: [{ appId: 'malware' }] })).state;
    expect(r.settings).toMatchObject({ theme: 'aether-dark', userName: 'Kit', volume: createPersistent().settings.volume }); expect(r.notes.map((n) => n.id)).toEqual(['n']); expect(r.fs.c.name).toBeTruthy(); expect(r.windows).toEqual([]);
  });
  it('migrates v1 and refuses to guess at newer versions', () => { expect(parsePayload(wrap({ timer: {}, settings: { theme: 'midnight' } }, 1)).state.settings.theme).toBe('midnight'); expect(parsePayload(wrap({}, 99)).issue).toBe('newer'); });
});

describe('search, pages and helpers', () => {
  const titles = (q: string) => search(q, { fs: getState().fs, recents: [] }).flatMap((g) => g.hits.map((h) => h.label));
  it('finds apps, settings and files', () => { expect(titles('calc')[0]).toBe('Calculator'); expect(titles('wifi')).toContain('Wi-Fi'); expect(titles('project ideas').join()).toContain('Project Ideas'); expect(titles('zzzqqq')).toEqual([]); });
  it('only offers http(s) as external addresses', () => {
    expect(parseAddress('example.com')).toEqual({ kind: 'external', url: 'https://example.com/' }); expect(parseAddress('aether://help')).toEqual({ kind: 'internal', url: 'aether://help' });
    for (const u of ['javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd']) expect(parseAddress(u).kind, u).toBe('search');
  });
  it('resolves page links safely', () => {
    expect(resolveLink('../b?x=1', 'https://a.example/c/d')).toBe('https://a.example/b?x=1'); expect(resolveLink('javascript:alert(1)', 'https://a.example/')).toBeNull(); expect(resolveLink('data:text/html,x', 'https://a.example/')).toBeNull();
    expect(resolveLink('//duckduckgo.com/l/?uddg=https%3A%2F%2Fb.example%2F', 'https://html.duckduckgo.com/')).toBe('https://b.example/'); expect(resolveLink('//duckduckgo.com/l/?uddg=javascript%3Aalert(1)', 'https://html.duckduckgo.com/')).toBeNull();
  });
  it('has working links between internal pages', () => { for (const p of PAGES) for (const [, u] of p.body.matchAll(/\]\((aether:[^)]+)\)/g)) expect(PAGES.some((x) => x.url === u), u).toBe(true); expect(searchPages('snap')[0].page.url).toBe('aether://help'); });
  it('builds a six-week month grid', () => { const g = monthGrid(2026, 1, 1); expect(g).toHaveLength(42); expect(g[0].getDay()).toBe(1); expect(g.some((d) => d.getMonth() === 1 && d.getDate() === 28)).toBe(true); });
  it('formats durations, picks ink and fits resolutions', () => { expect(formatDuration(61_000)).toBe('01:01'); expect(inkOn('#ffffff')).not.toBe(inkOn('#000000')); expect(THEMES).toHaveLength(5); expect(computeFit(960, 540, 1, '1920x1080')).toMatchObject({ w: 1920, h: 1080, scale: 0.5 }); computeFit(1440, 900, 1, 'native'); });
});
