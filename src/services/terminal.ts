import * as act from '@/app/actions';
import { ALL_APPS, isAppId } from '@/app/appMeta';
import { getState } from '@/app/systemStore';
import type { ThemeId } from '@/app/systemTypes';
import * as vfs from './filesystem';
import { formatBytes } from './format';
import { THEMES, themeById } from './themes';

/** Simulated shell. Commands only reach the virtual disk and the shared system actions. */
export interface TermLine { kind: 'in' | 'out' | 'err' | 'accent'; text: string }
export interface TermResult { lines: TermLine[]; cwd: string; clear?: boolean }
const HELP: [string, string][] = [
  ['help', 'Show this list'], ['ls, dir [path]', 'List a folder'], ['cd <path>', 'Change folder (.. goes up, ~ is home)'], ['pwd', 'Show the current folder'],
  ['cat, type <file>', 'Print a text file'], ['mkdir <name>', 'Create a folder'], ['touch <name>', 'Create an empty file'], ['rm <name>', 'Move an item to the Recycle Bin'],
  ['echo <text> [> file]', 'Print text, or write it to a file'], ['open <app or file>', 'Open an app, file or folder'],
  ['theme <name>', `Change theme: ${THEMES.map((t) => t.id.replace('aether-', '')).join(', ')}`], ['desktop <new|next|prev|n>', 'Work with virtual desktops'],
  ['date, time', 'Show the date or time'], ['whoami, hostname, ver', 'About this session'], ['history', 'Show previous commands'], ['clear, cls', 'Clear the screen'],
];
export const COMMAND_NAMES = ['help', 'clear', 'cls', 'date', 'time', 'whoami', 'hostname', 'pwd', 'ls', 'dir', 'cd', 'mkdir', 'touch', 'rm', 'echo', 'type', 'cat', 'ver', 'theme', 'open', 'desktop', 'history'];

/** Splits on spaces while honouring double quotes. */
export const tokenize = (s: string) => [...s.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);

export function runTerminal(input: string, cwd: string, history: string[]): TermResult {
  const [cmd = '', ...args] = tokenize(input);
  const rest = input.trim().slice(cmd.length).trim();
  const fs = getState().fs;
  if (!fs[cwd] || vfs.isTrashed(fs, cwd)) cwd = vfs.HOME;
  const out = (...t: string[]): TermResult => ({ cwd, lines: t.map((text) => ({ kind: 'out', text })) });
  const err = (text: string): TermResult => ({ cwd, lines: [{ kind: 'err', text }] });
  const arg = args.join(' ');
  const find = (p: string) => vfs.resolvePath(fs, cwd, p);
  try {
    switch (cmd.toLowerCase()) {
      case '': return { cwd, lines: [] };
      case 'help': return out(...HELP.map(([c, d]) => `  ${c.padEnd(28)}${d}`), '', '  This shell is simulated. It can’t see or change your computer.');
      case 'clear': case 'cls': return { cwd, lines: [], clear: true };
      case 'date': return out(new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }));
      case 'time': return out(new Date().toLocaleTimeString());
      case 'whoami': return out(`aether\\${getState().settings.userName.toLowerCase().replace(/\s+/g, '.')}`);
      case 'hostname': return out('AETHER-13');
      case 'ver': return out(`Windows 13 Aether Desktop Edition [Concept build ${getState().update.build}]`, 'Unofficial design concept, running in a browser.');
      case 'pwd': return out(vfs.pathOf(fs, cwd));
      case 'ls': case 'dir': {
        const n = arg ? find(arg) : fs[cwd];
        if (!n) return err(`${cmd}: ${arg}: no such file or folder`);
        if (!vfs.isContainer(n)) return out(`${formatBytes(n.size).padStart(10)}  ${n.name}`);
        const items = vfs.sortNodes(vfs.childrenOf(fs, n.id), 'name', 1);
        return { cwd, lines: [{ kind: 'out', text: ` ${vfs.pathOf(fs, n.id)}` }, ...(items.length ? items.map((c): TermLine => ({ kind: c.kind === 'file' ? 'out' : 'accent', text: `${new Date(c.modified).toLocaleDateString(undefined, { year: 'numeric', month: '2-digit', day: '2-digit' })}  ${(c.kind === 'file' ? formatBytes(c.size) : '<DIR>').padStart(10)}  ${c.name}` })) : [{ kind: 'out' as const, text: '  (empty)' }])] };
      }
      case 'cd': {
        if (!arg) return out(vfs.pathOf(fs, cwd));
        const n = find(arg);
        if (!n) return err(`cd: ${arg}: no such folder`);
        if (!vfs.isContainer(n)) return err(`cd: ${n.name} is a file`);
        return { cwd: n.id, lines: [] };
      }
      case 'mkdir': if (!arg) return err('usage: mkdir <name>'); return out(`Created ${vfs.pathOf(getState().fs, act.createFolder(cwd, arg, true).id)}`);
      case 'touch': if (!arg) return err('usage: touch <name>'); if (vfs.findChild(fs, cwd, arg)) return err(`touch: ${arg} already exists`); act.createFile(cwd, { name: arg, content: '' }, true); return out(`Created ${arg}`);
      case 'rm': {
        const n = arg ? find(arg) : null;
        if (!n) return err(arg ? `rm: ${arg}: no such file or folder` : 'usage: rm <name>');
        if (n.system || n.kind === 'drive') return err(`rm: ${n.name} is protected`);
        act.trashItems([n.id]); return out(`Moved ${n.name} to the Recycle Bin`);
      }
      case 'echo': {
        const m = rest.match(/^(.*?)\s*>\s*("?)([^">]+)\2$/);
        if (!m) return out(rest.replace(/^"(.*)"$/, '$1'));
        const text = `${m[1].replace(/^"(.*)"$/, '$1')}\n`, name = m[3].trim(), ex = vfs.findChild(fs, cwd, name);
        if (ex && ex.kind !== 'file') return err(`echo: ${name} is a folder`);
        if (ex) act.writeText(ex.id, text); else act.createFile(cwd, { name, content: text }, true);
        return out(`Wrote ${name}`);
      }
      case 'type': case 'cat': {
        const n = arg ? find(arg) : null;
        if (!n) return err(arg ? `${cmd}: ${arg}: no such file` : `usage: ${cmd} <file>`);
        if (n.kind !== 'file') return err(`${cmd}: ${n.name} is a folder`);
        if (n.content === undefined) return err(`${cmd}: ${n.name} is a binary file. Try: open "${n.name}"`);
        const lines = n.content.replace(/\n$/, '').split('\n');
        return out(...lines.slice(0, 200).map((l) => (l.length > 400 ? `${l.slice(0, 400)}…` : l)), ...(lines.length > 200 ? [`… ${lines.length - 200} more lines`] : []));
      }
      case 'theme': {
        if (!arg) return out(`Current theme: ${themeById(getState().settings.theme).name}`, `Available: ${THEMES.map((t) => t.id.replace('aether-', '')).join(', ')}`);
        const q = arg.toLowerCase().replace(/\s+/g, '-');
        const t = THEMES.find((x) => x.id === q || x.id === `aether-${q}`);
        if (!t) return err(`theme: “${arg}” isn’t a theme`);
        act.setTheme(t.id as ThemeId, true); return out(`Theme set to ${t.name}`);
      }
      case 'open': {
        if (!arg) return err('usage: open <app or file>');
        const q = arg.toLowerCase();
        const app = isAppId(q) ? q : ALL_APPS.find((a) => a.name.toLowerCase() === q || a.name.toLowerCase().replace(/\s/g, '') === q || a.keywords.includes(q))?.id;
        if (app) { act.openApp(app); return out(`Opening ${ALL_APPS.find((a) => a.id === app)!.name}`); }
        const n = find(arg);
        if (!n) return err(`open: no app or file called “${arg}”`);
        act.openNode(n.id); return out(`Opening ${n.name}`);
      }
      case 'desktop': {
        const { desktops, activeDesktopId } = getState();
        if (!arg) return out(...desktops.map((d, i) => `${d.id === activeDesktopId ? '*' : ' '} ${i + 1}  ${d.name}`));
        if (arg === 'new') { const id = act.createDesktop(); act.switchDesktop(id); return out('Created a new desktop'); }
        if (arg === 'next' || arg === 'prev') { act.cycleDesktop(arg === 'next' ? 1 : -1); return out('Switched desktop'); }
        const d = desktops[Number(arg) - 1];
        if (!d) return err(`desktop: there’s no desktop ${arg}`);
        act.switchDesktop(d.id); return out(`Switched to ${d.name}`);
      }
      case 'history': return out(...history.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`));
      default: return err(`${cmd}: command not found. Type help to see what’s available.`);
    }
  } catch (e) { return err(`${cmd}: ${e instanceof Error ? e.message : 'failed'}`); }
}

/** Tab completion for command names and entries in the current folder. */
export function complete(input: string, cwd: string): string | null {
  const m = input.match(/^(.*\s)?("?)([^"]*)$/);
  if (!m) return null;
  const [, head = '', , partial] = m;
  if (!head) return COMMAND_NAMES.find((c) => c.startsWith(partial.toLowerCase())) ?? null;
  const hit = vfs.sortNodes(vfs.childrenOf(getState().fs, cwd), 'name', 1).find((n) => n.name.toLowerCase().startsWith(partial.toLowerCase()));
  return hit && partial ? `${head}${hit.name.includes(' ') ? `"${hit.name}"` : hit.name}` : null;
}
