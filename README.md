# Windows 13 Concept

**The next generation desktop.** An interactive desktop operating system that runs entirely in a browser tab: a window manager, virtual desktops, a virtual filesystem and twelve working apps, drawn in an original design language called **Aether**.

> **Unofficial.** This is an independent creative concept. It is not a Microsoft product, and it is not affiliated with, endorsed by or sponsored by Microsoft. "Windows" is a trademark of Microsoft. Nothing here is a real operating system, and nothing gets installed on your computer. All icons, wallpapers, sounds and music are original to this project, apart from the open-source Lucide interface glyphs and the Hanken Grotesk and JetBrains Mono fonts.

## Run it

You need Node.js 20.19 or newer, or 22.12 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open the address it prints, normally http://localhost:5173.

Production build, written to `dist/` and servable from any static host or subfolder:

```bash
npm run build
```

```bash
npm run preview
```

## Features

**Shell**
- Boot, lock screen, optional first-run setup, restart and simulated shut down
- Three-island taskbar, Start, universal search, Quick Settings, notifications, widgets, context menus
- Aether Assistant: a local command interpreter that really performs what it reports. It is not an AI model.
- Five themes, custom accent, six wallpapers plus your own pictures, transparency, corner and text-size controls

**Windows**
- Drag, resize from any edge, maximise, minimise, focus order
- Snap by dragging to an edge, from the layout flyout on the maximise button, or by keyboard
- Task View with live previews, and virtual desktops you can add, rename and close

**Apps**
- **File Explorer**: create, rename, copy, move, search and restore on a virtual disk
- **Settings**: eleven categories, each control connected to the desktop
- **Browser**: opens real websites, live or in reader view, with Wikipedia search, tabs, history and favourites
- **Notes**: autosave and Markdown preview
- **Photos**, **Paint**, and **Media Player** with three tracks synthesised in the browser
- **Calendar**, **Clock** (world clock, timer, stopwatch), **Calculator**, **Terminal**, **Task Manager**

**Everywhere**
- Keyboard operation, visible focus, reduced motion, high contrast, text up to 140%
- Layouts for desktop, tablet and phone
- An error in one app or panel stays in that app or panel

## Keyboard shortcuts

| Keys | Action |
|---|---|
| Ctrl + K | Search |
| Alt + S | Open or close Start |
| Ctrl + Shift + Space | Task View |
| Ctrl + Shift + A | Aether Assistant |
| Ctrl + Alt + T | Terminal |
| Ctrl + ` or Alt + Tab | Switch windows |
| Ctrl + Alt + Arrow | Snap, maximise, restore or minimise |
| Ctrl + Alt + PgUp / PgDn | Previous or next desktop |
| Alt + Shift + W | Close the active window |
| Alt + Shift + N or Ctrl + Shift + N | New folder in File Explorer |
| Ctrl + S | Save the active note or drawing |
| F2 / Delete | Rename / move to the Recycle Bin |
| Esc | Close the open panel or menu |

Your real system or browser may claim some of these first, usually Alt + Tab, Ctrl + Alt + T and Ctrl + Shift + N. Each has an alternative in the table or on the taskbar.

## What is saved

Everything stays in this browser. There is no server and no account.

- **localStorage**, key `aether.win13`: settings, files, notes, events, notifications, desktops and window positions. The data carries a schema version, and older versions are migrated.
- **IndexedDB**: pictures and drawings.
- Damaged data is copied to `aether.win13.backup`, then the desktop starts with safe defaults. Individual bad entries are dropped and the rest is kept.
- **Settings > System > Reset** erases it all, after asking.
- Clearing site data, or using a private window, loses everything.

## Simulation boundaries

- **Files** live on a virtual disk. The page sees a real file only when you choose one in the browser's file picker.
- **Wi-Fi, Bluetooth, battery, brightness and updates** are simulated. They change this desktop, never your hardware.
- **Task Manager** lists real windows of the simulation with invented CPU and memory figures.
- **Terminal** implements a fixed list of commands. There is no `eval` and no access to your computer.
- **Browser** is a page inside your browser, so it follows your browser's rules. Sites that allow framing open live. Sites that forbid it open in a text-and-images reader view that runs none of their code. You can't sign in through reader view, and sites built entirely with scripts need a real tab.
- **Lock screen** never asks for a password.
- **Shortcuts** taken by your operating system cannot be overridden by a web page.

### How the Browser reaches the web

A web page can't read other sites, so `npm run dev` and `npm run preview` include a small gateway (`server/webGateway.ts`). It only makes GET requests, sends no cookies, refuses private network addresses, and answers only this app. It checks whether a site allows framing and never overrides the answer.

If you host `dist/` as static files there is no gateway: sites that allow framing still open live, but reader view is unavailable. A host that blocks frames altogether can't show websites.

## Tests

```bash
npm test
```

```bash
npm run typecheck
```

Browser tests run against the production build, so build first. They need Playwright, which is not a dependency:

```bash
npm install --no-save playwright && npx playwright install chromium
```

```bash
npm run build && npm run test:e2e
```

Add group names to run part of it, for example `node e2e/run.mjs windows files`.

## Stack

React 19, TypeScript (strict), Vite, Zustand, Lucide icons, plain CSS with design tokens, Vitest.

```text
src/app         store, actions, app registry, shortcuts, shared types
src/services    filesystem, persistence, search, assistant, terminal, calculator, themes
src/windows     window manager, snapping, Task View
src/desktop     desktop surface and icons
src/shell       taskbar, Start and every panel
src/apps        the apps, each loaded on demand
server          web gateway for the Browser app
src/components  shared controls and icons
src/styles      tokens, materials, shell, windows, apps
e2e             browser tests
```

State lives in one store and changes only through `src/app/actions`. That is why the Terminal, the Assistant and Settings can never disagree about what the theme is.

## Add an app

1. Add its id to `AppId` in `src/app/systemTypes.ts`.
2. Describe it in `src/app/appMeta.ts`: name, keywords, default and minimum size.
3. Draw its icon and list it in `ICONS` in `src/components/icons/AppIcons.tsx`.
4. Create `src/apps/MyApp.tsx` with a default export:

   ```tsx
   import type { AppProps } from '@/app/registry';

   export default function MyApp({ win }: AppProps) {
     return <div>Window {win.id}</div>;
   }
   ```

5. Register it in `components` in `src/app/registry.tsx` with `lazy(() => import('@/apps/MyApp'))`.

TypeScript reports any step you miss. Start, search, the taskbar, the Terminal's `open` command and Task Manager pick the app up from the registry.

To regenerate the wallpapers after editing `scripts/render-wallpapers.mjs`, run `npm run wallpapers` (also needs Playwright).
