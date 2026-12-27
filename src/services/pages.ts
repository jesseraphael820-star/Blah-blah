/** Internal pages for the Browser app. Links: [label](aether://…) navigates, [label](cmd:…) runs a system command. */
export interface InternalPage { url: string; title: string; summary: string; body: string }
export const PAGES: InternalPage[] = [
  { url: 'aether://welcome', title: 'Windows 13 Welcome', summary: 'What this desktop is and where to start', body: `# Welcome to Windows 13
An imagined desktop, several generations out. It runs in a browser tab, keeps its files in browser storage and behaves like an operating system wherever a web page can.

This is an unofficial design concept. It isn’t made, endorsed or distributed by Microsoft.

## Start here
- [Open File Explorer](cmd:open:explorer) and look through the sample files
- [Choose a wallpaper](cmd:open:settings:page=personalization&anchor=wallpaper) or [run setup](cmd:setup)
- [Open Task View](cmd:task-view) to see your windows and desktops together
- Read the [Personalization Guide](aether://personalization)

## What’s real and what isn’t
Notes, files, events, drawings and settings are real data, saved on this device in this browser. Wi-Fi, Bluetooth, battery, updates and performance numbers are simulated. Nothing here can see or change your actual computer.` },
  { url: 'aether://design', title: 'Aether Design Guide', summary: 'The fictional design language behind the shell', body: `# Aether Design Guide
Aether is the design language of this concept. It treats the desktop as a physical stack of glass, lit from above.

## Light comes from one place
Every pane has a brighter top edge and a shadow below it. If a surface is higher, the shadow is longer. Nothing glows without a reason.

## Glass gives way to text
Panels blur and tint what’s behind them. Anything you need to read sits on a more opaque layer. Turn on [high contrast](cmd:open:settings:page=accessibility&anchor=contrast) and the glass disappears completely.

## Things keep their identity
A minimised window travels to its own taskbar button. Task View shows the real windows, still running, rather than pictures of them.

## Corners are concentric
A control inside a card has a smaller radius than the card, and the card a smaller radius than the window. You can [change the family](cmd:open:settings:page=personalization&anchor=corners) from round to square and the relationship holds.

## One accent
A single color marks what’s selected, active or primary. Pick any color: text on top of it switches between ink and white to stay legible.

## Timing
- Controls respond in about 130 milliseconds
- Menus arrive in about 190
- Windows settle in about 250
- Full-screen changes take about 360

With reduced motion on, all of these become instant.` },
  { url: 'aether://help', title: 'System Help', summary: 'Windows, files, shortcuts and fixes', body: `# System Help
## Arrange windows
Drag a title bar to the left or right edge for half the screen, to a corner for a quarter, to the bottom for the lower half, or to the top to maximise. Hover the maximise button to pick from six layouts. Dragging a snapped window away gives it back its old size.

## Use more than one desktop
[Task View](cmd:task-view) lists your desktops along the top. Drag a window onto a desktop to move it, or right-click it and choose Move to desktop. Closing a desktop moves its windows to the one beside it.

## Find things
Press Ctrl + K. Search looks through apps, settings, virtual files and system actions. It never looks at your real computer.

## Work with files
Files behave as you’d expect: rename with F2, delete with Del, copy with Ctrl + C. Deleted items wait in the [Recycle Bin](cmd:open-bin) until you empty it.

## Keyboard shortcuts
Some combinations belong to your browser or your real operating system. The full list, with alternatives, is in [Settings](cmd:open:settings:page=accessibility&anchor=shortcuts).

## If something looks wrong
- An app that crashes offers a Reopen button. Other windows aren’t affected.
- Text too small? [Change text size](cmd:open:settings:page=accessibility&anchor=textsize)
- To start over, use [Reset this desktop](cmd:open:settings:page=system&anchor=reset). It removes everything saved here.` },
  { url: 'aether://personalization', title: 'Personalization Guide', summary: 'Themes, wallpapers, accents and the taskbar', body: `# Personalization Guide
## Themes
There are five. Aether Dark and Aether Light are the everyday pair. Midnight is close to black for dim rooms, Arctic is pale and icy, and Aurora tints its glass green and violet. [Switch light and dark](cmd:toggle-theme) or [see them all](cmd:open:settings:page=personalization&anchor=theme).

## Wallpapers
The six built-in wallpapers were made for this concept. To use your own picture, [open Photos](cmd:open:photos), import it, and choose Set as wallpaper. Each desktop can also have its own: right-click its thumbnail in [Task View](cmd:task-view).

## The taskbar
Right-click it to centre or left-align icons, make it compact or hide it automatically. Right-click any app to pin it or change its position.

## Pairings worth trying
- Midnight with Midnight Circuit and the Cobalt accent
- Arctic with Arctic Bloom and Glacier
- Aurora with Violet Nebula and Moss
- Aether Dark with Solar Horizon and Ember` },
];
export const pageByUrl = (url: string) => PAGES.find((p) => p.url === url);
export const HOME_URL = 'aether://start', HISTORY_URL = 'aether://history';
export const titleFor = (url: string) => (url === HOME_URL ? 'New tab' : url === HISTORY_URL ? 'History' : pageByUrl(url)?.title ?? url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]);

export type Address = { kind: 'internal'; url: string } | { kind: 'external'; url: string } | { kind: 'search'; query: string };
/** Classifies typed text. Only http(s) is ever offered as an external address. */
export function parseAddress(raw: string): Address {
  const t = raw.trim();
  if (/^aether:\/\//i.test(t)) return { kind: 'internal', url: t.toLowerCase().replace(/\/$/, '') };
  const named = PAGES.find((p) => p.title.toLowerCase() === t.toLowerCase());
  if (named) return { kind: 'internal', url: named.url };
  if (!/\s/.test(t) && (/^https?:\/\//i.test(t) || /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(t))) { try { const u = new URL(/^https?:/i.test(t) ? t : `https://${t}`); if (u.protocol === 'https:' || u.protocol === 'http:') return { kind: 'external', url: u.href }; } catch { /* fall through to search */ } }
  return { kind: 'search', query: t };
}
export function searchPages(q: string): { page: InternalPage; snippet: string }[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return PAGES.map((page) => {
    const text = page.body.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/^#.*$/gm, '').replace(/\s+/g, ' '), low = text.toLowerCase();
    const n = words.reduce((s, w) => s + low.split(w).length - 1 + (page.title.toLowerCase().includes(w) ? 6 : 0), 0), i = Math.max(0, low.indexOf(words[0] ?? '') - 50);
    return { page, n, snippet: `${i ? '…' : ''}${text.slice(i, i + 160).trim()}…` };
  }).filter((r) => r.n > 0).sort((a, b) => b.n - a.n);
}
