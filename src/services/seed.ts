import type { CalendarEvent, FsMap, FsNode, Note } from '@/app/systemTypes';
import { ARTWORK } from './artwork';
import { DESKTOP, DOCUMENTS, DOWNLOADS, HOME, MUSIC, PICTURES, ROOT } from './filesystem';
import { dateKey } from './format';
import { WALLPAPERS } from './wallpapers';

const DAY = 86_400_000;

const GETTING_STARTED = `# Getting Started

Welcome. This desktop runs entirely in your browser, so feel free to poke at everything.

- Drag a window to the left, right or bottom edge to snap it, or to the top to maximise it.
- Hover the maximise button for snap layouts.
- Press Ctrl + K to search apps, settings and files.
- Press Ctrl + Shift + Space for Task View and extra desktops.
- Right-click almost anything. On a touch screen, press and hold.

Everything you change is kept in this browser only. You can reset it from Settings > System.
`;
const WELCOME = `# Welcome to Windows 13

This is an unofficial design concept: a desktop that behaves like an operating system but lives on a web page. It is not a Microsoft product.

The files you see here are virtual. Creating, renaming and deleting them never touches your real computer.

## Three things to try
- Ask Aether Assistant to "set a timer for five minutes".
- Open Paint, draw something and save it. It will show up in Pictures.
- Open Terminal and type "help".
`;
const DESIGN_NOTES = `# Aether Design Notes

Aether is the fictional design language behind this concept.

- Depth: layered surfaces with one light source, always from above.
- Clarity: glass is never allowed to win against text.
- Continuity: windows travel to and from the taskbar, so you know where they went.
- Precision: corner radii are concentric. An inner radius equals the outer radius minus the gap.
- Calm intelligence: the assistant waits to be asked.
- Personal expression: one accent colour drives every highlight in the system.
`;
const IDEAS = `# Project Ideas

- [ ] A reading list that sorts itself by how long each piece takes
- [ ] Synth patches made only from the sounds this desktop uses
- [ ] A poster series based on the six built-in wallpapers
- [x] Try the three-column snap layout on a wide display
- [ ] Rename the desktops: Focus, Research, Everything Else
`;
const README = `This Downloads folder is part of a simulation.

Nothing was downloaded. To bring in your own picture or song, open Photos or Media Player and choose Import. The file you pick is copied into this browser's storage and nowhere else.
`;

export function seedFs(now = Date.now()): FsMap {
  const fs: FsMap = {};
  const add = (n: Partial<FsNode> & Pick<FsNode, 'id' | 'name' | 'parentId'>, ageDays = 12) => {
    const t = now - ageDays * DAY;
    fs[n.id] = { kind: 'folder', created: t, modified: t, size: n.content ? new TextEncoder().encode(n.content).length : 0, ...n };
  };
  const text = (id: string, parentId: string, name: string, content: string, age: number) => add({ id, parentId, name, kind: 'file', content }, age);
  add({ id: ROOT, parentId: null, name: 'Local Disk (C:)', kind: 'drive', system: true }, 90);
  add({ id: 'users', parentId: ROOT, name: 'Users', system: true }, 90);
  add({ id: HOME, parentId: 'users', name: 'User', system: true }, 90);
  add({ id: 'system', parentId: ROOT, name: 'System', system: true }, 90);
  add({ id: 'applications', parentId: ROOT, name: 'Applications', system: true }, 90);
  for (const [id, name] of [[DESKTOP, 'Desktop'], [DOCUMENTS, 'Documents'], [DOWNLOADS, 'Downloads'], [PICTURES, 'Pictures'], [MUSIC, 'Music'], ['videos', 'Videos']] as const)
    add({ id, parentId: HOME, name, system: true }, 60);

  text('f-start', DESKTOP, 'Getting Started.txt', GETTING_STARTED, 0.01);
  text('f-welcome', DOCUMENTS, 'Welcome to Windows 13.txt', WELCOME, 1);
  text('f-notes', DOCUMENTS, 'Aether Design Notes.txt', DESIGN_NOTES, 4);
  text('f-ideas', DOCUMENTS, 'Project Ideas.txt', IDEAS, 2);
  add({ id: 'f-archive', parentId: DOCUMENTS, name: 'Archive' }, 20);
  text('f-budget', 'f-archive', 'Studio budget.csv', 'Item,Planned,Actual\nDisplay,900,864\nDesk lamp,60,72\nPrints,140,118\n', 20);
  text('f-readme', DOWNLOADS, 'Readme.txt', README, 6);
  ARTWORK.forEach((a, i) => text(a.id, PICTURES, a.name, a.svg(), 3 + i));
  add({ id: 'f-wallpapers', parentId: PICTURES, name: 'Wallpapers' }, 30);
  WALLPAPERS.forEach((w, i) => add({ id: `wp-${w.id}`, parentId: 'f-wallpapers', name: `${w.name}.webp`, kind: 'file', ref: `builtin:${w.id}`, size: 210_000 + i * 31_000 }, 30));
  [['glass-tide', 'Glass Tide.wav'], ['low-orbit', 'Low Orbit.wav'], ['first-light', 'First Light.wav']].forEach(([id, name], i) =>
    add({ id: `tr-${id}`, parentId: MUSIC, name, kind: 'file', ref: `track:${id}`, size: 1_411_244 + i * 88_200 }, 15));
  text('f-sysinfo', 'system', 'version.ini', '[Windows13]\nedition=Aether Desktop Edition\nstatus=unofficial concept\nkernel=none, this is a web page\n', 90);
  text('f-bootlog', 'system', 'boot.log', '[ok] mount virtual disk C:\n[ok] start Aether compositor\n[ok] load personalization\n[ok] desktop ready\n', 1);
  text('f-appsreadme', 'applications', 'About this folder.txt', 'Installed apps are listed in Settings > Apps. They are web components, not programs.\n', 90);
  return fs;
}

export function seedNotes(now = Date.now()): Note[] {
  return [
    { id: 'note-welcome', title: 'Welcome to Notes', created: now - 60_000, modified: now - 60_000, body: `This is Notes, part of an unofficial Windows 13 concept that runs in your browser.

Everything here saves as you type and stays on this device, in this browser's local storage.

## What you can do
- Search across every note from the sidebar
- Use **bold**, *italic*, headings and lists, then switch to Preview
- Open any .txt file from File Explorer and edit it here
- Press Ctrl + S if saving by hand makes you feel better` },
    { id: 'note-ideas', title: 'Workspace ideas', created: now - DAY, modified: now - DAY, body: `Desktop 1: writing, with Notes on the left half and Browser on the right.
Desktop 2: making, with Paint maximised and Media Player in a corner.

Try the Aurora theme in the evening.` },
  ];
}

export function seedEvents(today = new Date()): CalendarEvent[] {
  const at = (d: number) => dateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() + d));
  return [
    { id: 'ev-1', date: at(0), title: 'Explore Windows 13', time: '10:00', notes: 'Try snapping, desktops and the assistant.', color: '#5cc4d6' },
    { id: 'ev-2', date: at(2), title: 'Wallpaper review', time: '14:30', notes: 'Pick a favourite from the six originals.', color: '#9a8cff' },
    { id: 'ev-3', date: at(6), title: 'Tidy the Downloads folder', time: '', notes: '', color: '#e0b34a' },
  ];
}
