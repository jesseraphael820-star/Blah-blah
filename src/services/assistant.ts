import * as act from '@/app/actions';
import { ALL_APPS } from '@/app/appMeta';
import { getState } from '@/app/systemStore';
import type { AppId, ThemeId } from '@/app/systemTypes';
import { DESKTOP, DOCUMENTS, FsError, HOME } from './filesystem';
import { ACCENTS, themeById } from './themes';
import { score, search } from './search';
import { SETTINGS_PAGES } from './settingsIndex';
import { WALLPAPERS } from './wallpapers';
import { formatDuration } from './format';
import { evaluate } from './calculator';

/** Local, rule-based intents. No network, no model: text in, one typed intent out. */
export type Intent =
  | { type: 'open-app'; appId: AppId } | { type: 'close-app'; appId: AppId } | { type: 'open-settings'; page: string }
  | { type: 'theme'; id: ThemeId } | { type: 'accent'; value: string; name: string } | { type: 'wallpaper'; id: string }
  | { type: 'timer'; ms: number } | { type: 'cancel-timer' }
  | { type: 'toggle'; what: 'focus' | 'wifi' | 'bluetooth' | 'airplane' | 'transparency' | 'sounds' | 'nightlight'; on: boolean }
  | { type: 'folder'; name: string; where: 'desktop' | 'documents' } | { type: 'note'; text: string }
  | { type: 'files' } | { type: 'volume'; value: number } | { type: 'mute'; on: boolean } | { type: 'brightness'; value: number }
  | { type: 'new-desktop' } | { type: 'show-desktop' } | { type: 'task-view' } | { type: 'lock' } | { type: 'time' } | { type: 'date' }
  | { type: 'find'; query: string } | { type: 'math'; expr: string } | { type: 'help' } | { type: 'hello' } | { type: 'identity' } | { type: 'unknown' };

const NUMBER_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, 'twenty-five': 25, thirty: 30, forty: 40, 'forty-five': 45, fifty: 50, sixty: 60, ninety: 90, half: 0.5 };
export function parseDuration(text: string): number | null {
  let total = 0, found = false;
  const re = /(\d+(?:\.\d+)?|[a-z]+(?:-[a-z]+)?)\s*(?:-\s*)?(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/g;
  const clean = text.toLowerCase().replace(/half an hour/g, '30 minutes').replace(/(twenty|forty) five/g, '$1-five');
  for (const [, n, unit] of clean.matchAll(re)) {
    const v = /^\d/.test(n) ? Number(n) : NUMBER_WORDS[n];
    if (v === undefined) continue;
    total += v * (unit[0] === 'h' ? 3_600_000 : unit[0] === 'm' ? 60_000 : 1000); found = true;
  }
  return found && total > 0 ? Math.round(total) : null;
}

const APP_ALIASES: [RegExp, AppId][] = [
  [/\b(file explorer|explorer|files?|folders?|this pc)\b/, 'explorer'], [/\bsettings?\b/, 'settings'], [/\b(browser|web)\b/, 'browser'], [/\b(terminal|console|shell)\b/, 'terminal'],
  [/\b(notes?|notepad)\b/, 'notes'], [/\bcalc(ulator)?\b/, 'calculator'], [/\b(photos?|gallery|pictures)\b/, 'photos'], [/\b(clock|stopwatch|world clock)\b/, 'clock'],
  [/\btask manager\b/, 'taskmanager'], [/\b(media( player)?|music( player)?)\b/, 'media'], [/\b(paint|drawing)\b/, 'paint'], [/\bcalendar\b/, 'calendar'],
];
const matchApp = (t: string): AppId | null => APP_ALIASES.find(([re]) => re.test(t))?.[1] ?? ALL_APPS.find((a) => t.includes(a.name.toLowerCase()))?.id ?? null;
const THEME_WORDS: [RegExp, ThemeId][] = [[/midnight/, 'midnight'], [/arctic/, 'arctic'], [/aurora/, 'aurora'], [/light|bright/, 'aether-light'], [/dark|night/, 'aether-dark']];
const TOGGLES: [RegExp, Extract<Intent, { type: 'toggle' }>['what']][] = [
  [/focus|do not disturb|dnd/, 'focus'], [/wi-?fi/, 'wifi'], [/bluetooth/, 'bluetooth'], [/airplane|flight/, 'airplane'], [/transparen|glass effect/, 'transparency'], [/night light/, 'nightlight'], [/(interface |system )?sounds/, 'sounds'],
];

export function parseIntent(raw: string): Intent {
  const original = raw.trim();
  const t = original.toLowerCase().replace(/[?!.]+$/, '').replace(/^(please|hey|ok|okay|could you|can you|would you|aether|assistant)[, ]+/g, '').trim();
  if (!t) return { type: 'unknown' };
  if (/^(help|what can you do|commands|what do you do)/.test(t)) return { type: 'help' };
  if (/^(hi|hello|hey|good (morning|afternoon|evening))\b/.test(t) && t.length < 24) return { type: 'hello' };
  if (/who are you|what are you|are you (an? )?(ai|real|chatgpt|claude|copilot)/.test(t)) return { type: 'identity' };

  const folder = original.match(/\b(?:create|make|new|add)\b.*?\bfolder\b(?:\s+(?:called|named))?\s*(.*)$/i);
  if (folder) {
    const where = /\b(?:in|on|to)\s+(?:my\s+|the\s+)?desktop\b/i.test(folder[1]) ? 'desktop' : 'documents';
    const name = folder[1].replace(/\b(?:in|on|to)\s+(?:my\s+|the\s+)?(?:documents|desktop)\b.*$/i, '').replace(/[?!.]+$/, '').replace(/^["“']|["”']$/g, '').trim();
    return { type: 'folder', name: name || 'New folder', where };
  }
  const note = original.match(/^(?:please\s+)?(?:take|make|create|write|add)\s+(?:a\s+)?(?:quick\s+)?note(?:\s+(?:that|saying|to|called|about))?[:\s]*(.*)$/i);
  if (note) return { type: 'note', text: note[1].trim() };
  if (/\b(cancel|stop|clear)\b.*\btimer\b/.test(t)) return { type: 'cancel-timer' };
  if (/\btimer\b|\bremind me in\b|\bcountdown\b/.test(t)) { const ms = parseDuration(t); if (ms) return { type: 'timer', ms }; if (/^(open|show)/.test(t)) return { type: 'open-app', appId: 'clock' }; return { type: 'timer', ms: 300_000 }; }

  const wall = WALLPAPERS.find((w) => t.includes(w.name.toLowerCase()));
  if (wall && !/theme/.test(t)) return { type: 'wallpaper', id: wall.id };
  if (/wallpaper|background/.test(t)) {
    const partial = WALLPAPERS.find((w) => w.name.toLowerCase().split(' ').some((x) => t.includes(x)));
    return partial ? { type: 'wallpaper', id: partial.id } : { type: 'open-settings', page: 'personalization' };
  }
  const accent = ACCENTS.find((a) => t.includes(a.name.toLowerCase()));
  if (/accent|highlight colou?r/.test(t)) return accent ? { type: 'accent', value: accent.value, name: accent.name } : { type: 'open-settings', page: 'personalization' };

  const turn = t.match(/\b(?:turn|switch)\s+(on|off)\b|\b(enable|disable|start|stop)\b|\b(on|off)$/);
  if (turn) {
    const word = turn[1] ?? turn[2] ?? turn[3];
    const what = TOGGLES.find(([re]) => re.test(t))?.[1];
    if (what) return { type: 'toggle', what, on: /on|enable|start/.test(word) };
  }
  if (/theme|mode|^(go |switch to )?(dark|light)$/.test(t)) { const th = THEME_WORDS.find(([re]) => re.test(t)); if (th) return { type: 'theme', id: th[1] }; if (/theme/.test(t)) return { type: 'open-settings', page: 'personalization' }; }

  const pct = t.match(/(\d{1,3})\s*(?:%|percent)?/);
  if (/\bvolume\b/.test(t) && pct) return { type: 'volume', value: Math.min(100, +pct[1]) };
  if (/\bbrightness\b/.test(t) && pct) return { type: 'brightness', value: Math.min(100, Math.max(20, +pct[1])) };
  if (/^unmute/.test(t)) return { type: 'mute', on: false };
  if (/^mute/.test(t)) return { type: 'mute', on: true };
  if (/new (virtual )?desktop|(create|add) (a )?(new )?(virtual )?desktop/.test(t)) return { type: 'new-desktop' };
  if (/show (me )?(the |my )?desktop|minimi[sz]e (all|everything)/.test(t)) return { type: 'show-desktop' };
  if (/task view/.test(t)) return { type: 'task-view' };
  if (/^lock\b/.test(t)) return { type: 'lock' };
  if (/what('s| is) the time|what time/.test(t)) return { type: 'time' };
  if (/what('s| is) (the date|today)|what day|today's date/.test(t)) return { type: 'date' };
  if (/^(show|open|browse|list)( me)?( all)? (my )?(files|documents)$/.test(t)) return { type: 'files' };

  const close = t.match(/^(?:close|quit|exit|end)\s+(.+)$/);
  if (close) { const a = matchApp(close[1]); if (a) return { type: 'close-app', appId: a }; }
  const open = t.match(/^(?:open|launch|start|run|show|show me|go to)\s+(?:the\s+|my\s+)?(.+)$/);
  if (open) {
    const page = SETTINGS_PAGES.find((p) => score(open[1].replace(/\s*settings?$/, ''), p.name) >= 70);
    if (/settings/.test(open[1]) && page) return { type: 'open-settings', page: page.id };
    const a = matchApp(open[1]);
    if (a) return { type: 'open-app', appId: a };
    return { type: 'find', query: open[1] };
  }
  const math = t.match(/^(?:what(?:'s| is)|calculate|compute)?\s*([-\d.\s+*/x×÷()%]+)$/);
  if (math && /\d\s*[-+*/x×÷%]\s*\d/.test(math[1])) return { type: 'math', expr: math[1].trim() };
  const find = t.match(/^(?:find|search(?: for)?|look for|where(?:'s| is))\s+(?:my\s+|the\s+)?(.+)$/);
  if (find) return { type: 'find', query: find[1] };
  const bare = matchApp(t);
  if (bare && t.split(' ').length <= 2) return { type: 'open-app', appId: bare };
  return { type: 'unknown' };
}


export const CAPABILITIES = ['Open settings', 'Change the theme to dark', 'Set a timer for five minutes', 'Turn on focus mode', 'Create a folder called Projects', 'Change the wallpaper to Solar Horizon'];
const TOGGLE_NAME = { focus: 'Focus mode', wifi: 'Simulated Wi-Fi', bluetooth: 'Simulated Bluetooth', airplane: 'Airplane mode', transparency: 'Transparency', sounds: 'Interface sounds', nightlight: 'Night light' };

/** Executes an intent through the shared action layer and reports what actually happened. */
export function executeIntent(i: Intent): { text: string; ok: boolean } {
  const done = (text: string) => ({ text, ok: true });
  const s = getState();
  switch (i.type) {
    case 'open-app': { act.openApp(i.appId); return done(`Opened ${ALL_APPS.find((a) => a.id === i.appId)!.name}.`); }
    case 'close-app': {
      const name = ALL_APPS.find((a) => a.id === i.appId)!.name;
      if (!s.windows.some((w) => w.appId === i.appId && !w.closing)) return { text: `${name} isn’t open.`, ok: false };
      act.closeApp(i.appId); return done(`Closed ${name}.`);
    }
    case 'open-settings': act.openApp('settings', { page: i.page }); return done(`Opened Settings at ${SETTINGS_PAGES.find((p) => p.id === i.page)?.name ?? 'the right page'}.`);
    case 'theme': act.setTheme(i.id, true); return done(`The theme is now ${themeById(i.id).name}.`);
    case 'accent': act.setAccent(i.value); return done(`Accent color set to ${i.name}.`);
    case 'wallpaper': act.setWallpaper(i.id, true); return done(`Wallpaper set to ${WALLPAPERS.find((w) => w.id === i.id)!.name}.`);
    case 'timer': act.runTimer(i.ms); return done(`Timer started for ${formatDuration(i.ms)}. I’ll send a notification when it ends.`);
    case 'cancel-timer': {
      if (!s.timers.main.endAt) return { text: 'There’s no timer running.', ok: false };
      act.resetTimer('main'); return done('Timer cancelled.');
    }
    case 'toggle': {
      ({ focus: act.setFocusMode, wifi: act.setWifi, bluetooth: act.setBluetooth, airplane: act.setAirplane,
        transparency: (on: boolean) => act.updateSettings({ transparency: on }), sounds: (on: boolean) => act.updateSettings({ sounds: on }), nightlight: (on: boolean) => act.updateSettings({ nightLight: on }) })[i.what](i.on);
      return done(`${TOGGLE_NAME[i.what]} is ${i.on ? 'on' : 'off'}.`);
    }
    case 'folder':
      try { const n = act.createFolder(i.where === 'desktop' ? DESKTOP : DOCUMENTS, i.name, true); return done(`Created “${n.name}” in ${i.where === 'desktop' ? 'Desktop' : 'Documents'}.`); }
      catch (e) { return { text: e instanceof FsError ? e.message : 'I couldn’t create that folder.', ok: false }; }
    case 'note': {
      const n = act.createNote(i.text ? { title: i.text.slice(0, 48), body: i.text } : {});
      act.openApp('notes', { noteId: n.id }); return done(i.text ? 'Saved that as a new note.' : 'Started a new note.');
    }
    case 'files': act.openApp('explorer', { folderId: HOME }); return done('Here are your files. They’re virtual and live in this browser.');
    case 'volume': act.setVolume(i.value); return done(`Volume set to ${i.value}%.`);
    case 'brightness': act.updateSettings({ brightness: i.value }); return done(`Desktop brightness set to ${i.value}%. Your real display isn’t affected.`);
    case 'mute': act.updateSettings({ muted: i.on }); return done(i.on ? 'Muted.' : 'Unmuted.');
    case 'new-desktop': act.switchDesktop(act.createDesktop()); return done('Created a new desktop and switched to it.');
    case 'show-desktop': act.showDesktop(); return done('Done.');
    case 'task-view': act.openPanel('taskview'); return done('Opened Task View.');
    case 'lock': setTimeout(act.lock, 500); return done('Locking the desktop.');
    case 'time': return done(`It’s ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`);
    case 'date': return done(`Today is ${new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}.`);
    case 'math': { const r = evaluate(i.expr); return r === null ? { text: 'I couldn’t work that out. Calculator might help.', ok: false } : done(`${i.expr} = ${r}`); }
    case 'find': {
      const hit = search(i.query, s)[0]?.hits[0];
      if (!hit) return { text: `I couldn’t find “${i.query}” on this desktop. I can only search the simulation, not the web or your computer.`, ok: false };
      if (hit.kind === 'file') act.openNode(hit.node.id); else if (hit.kind === 'app') act.openApp(hit.appId); else if (hit.kind === 'setting') act.openApp('settings', { page: hit.page, ...(hit.anchor ? { anchor: hit.anchor } : {}) }); else return { text: `Did you mean “${hit.label}”? Ask me to do it by name.`, ok: false };
      return done(`Opened ${hit.label}.`);
    }
    case 'hello': return done(`Hello${s.settings.userName && s.settings.userName !== 'User' ? `, ${s.settings.userName}` : ''}. What would you like to do?`);
    case 'identity': return done('I’m Aether Assistant, a small set of rules built into this concept desktop. I’m not a language model and I don’t go online. I turn short requests into system actions.');
    case 'help': return done(`I can open and close apps, change the theme, wallpaper or accent, set timers, toggle focus mode and the simulated radios, set volume and brightness, create folders and notes, find files and do quick sums.`);
    default: return { text: 'I can’t help with that one. I’m a local concept assistant with a fixed set of desktop skills, and I don’t have internet access or general knowledge. Try one of the suggestions below.', ok: false };
  }
}
