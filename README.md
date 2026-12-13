# cs2_external

External ESP / aimbot / triggerbot for Counter-Strike 2 (Windows 11 x64).
Read/write via `ReadProcessMemory`/`WriteProcessMemory` only — nothing injected
into `cs2.exe`. Overlay is a second transparent, click-through, topmost window
composited by DWM on top of the game; it never touches the game process, so
in-process memory scanners don't see it (screen capture / stream viewers do).

## Build

Needs MSVC (Visual Studio 2022), CMake, vcpkg.

```
git clone <this repo>
cd cs2-external
cmake -B build -DCMAKE_TOOLCHAIN_FILE=<vcpkg>/scripts/buildsystems/vcpkg.cmake
cmake --build build --config Release
```

Produces `cs2_external.exe` and `offset_dumper.exe` in `build/Release`.

## Per-build derivation (do this every CS2 patch)

Valve reshuffles `client.dll` on practically every content update — nothing
here hardcodes an offset number, everything loads from `offsets.cfg` at
startup so you never recompile for a patch, only re-dump.

1. Launch CS2, get to the main menu (so `client.dll` is mapped).
2. Run `offset_dumper.exe` from the same folder as `offsets.cfg` /
   `signatures.cfg`. It pattern-scans `client.dll` for the static pointers
   (`dwEntityList`, `dwLocalPlayerPawn`, `dwLocalPlayerController`,
   `dwViewMatrix`, `dwGlobalVars`) and appends resolved RVAs to `offsets.cfg`.
   - If a line prints `no match`, the signature in `signatures.cfg` is stale —
     resig it in IDA/Ghidra/x64dbg against the current binary, or pull a fresh
     signature pack (search GitHub for `cs2-dumper` / `cs2 external signatures`,
     many maintained repos track these weekly) and drop it into
     `signatures.cfg` using the documented format at the top of that file.
3. The member offsets (`m_iHealth`, `m_pGameSceneNode`, `m_vecAbsOrigin`,
   `m_angEyeAngles`, ...) are schema reflection fields, not fixed instructions,
   so `offset_dumper` can't pattern-scan them. Pull current values from the
   same kind of maintained public dump and paste them into `offsets.cfg`'s
   section 2 — they move far less often than the pointers above (only on
   schema-layout changes), but check them after any major update where ESP
   boxes start landing on nothing or crash the read.
4. Run `cs2_external.exe`. It refuses to start (`sane()` check in
   `src/offsets.cpp`) if any required field is still `0x0`, instead of
   silently reading garbage.

## Controls

- `INSERT` — toggle menu
- Hold `XBUTTON2` (side mouse button) — aimbot active while held
- Hold `XBUTTON1` — triggerbot active while held

## Detection notes

- Overlay process is fully external; VAC-style in-game memory/driver scans
  don't see it. It's still an open-handle `ReadProcessMemory` caller on
  `cs2.exe` — a kernel-driver anticheat (not currently what CS2 ships, but
  worth knowing if that changes) watching handle opens on the game process
  would see this attach.
- Aimbot moves the mouse via `SendInput` relative deltas, not a cursor
  teleport, so it composes with normal sensitivity — but constant-curvature
  smoothing is itself a statistical tell over many samples. Add jitter/
  overshoot variance in `src/aimbot.cpp::think` (`send_mouse_delta` call site)
  if this needs to survive aggregate flick-pattern review, not just a human
  watching a clip.
- No read of game memory writes anything back except the mouse/click
  `SendInput` calls (input injection, not memory writes) — there's no silent
  (direct `m_angEyeAngles` memory write) aim in this build; that variant is a
  much harder, more obvious signature (angle snap with zero input correlation)
  and isn't wired up here on purpose. Say if you want it added.
