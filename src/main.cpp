// cs2_external — windows 11 x64, external ESP/aimbot/triggerbot for Counter-Strike 2.
// attach is read/write via ReadProcessMemory/WriteProcessMemory only: no injection,
// no code running inside cs2.exe. run the game first, then this.
#include "memory.hpp"
#include "offsets.hpp"
#include "sdk.hpp"
#include "overlay.hpp"
#include "esp.hpp"
#include "aimbot.hpp"
#include "menu.hpp"
#include <windows.h>
#include <cstdio>

int main() {
    cs2::process proc;
    if (!proc.attach(L"cs2.exe")) {
        std::fprintf(stderr, "cs2.exe not found — start the game first\n");
        return 1;
    }

    auto client_mod = proc.get_module(L"client.dll");
    if (!client_mod) {
        std::fprintf(stderr, "client.dll not mapped yet — wait for the main menu to load\n");
        return 1;
    }

    cs2::offsets off;
    if (!off.load("offsets.cfg") || !off.sane()) {
        std::fprintf(stderr,
            "offsets.cfg missing/stale — regenerate it with tools/offset_dumper "
            "(see README.md, \"per-build derivation\")\n");
        return 1;
    }

    cs2::overlay::state ov;
    if (!cs2::overlay::init(ov)) {
        std::fprintf(stderr, "overlay init failed — is CS2 running in the foreground?\n");
        return 1;
    }

    cs2::menu::state menu_state;

    while (true) {
        auto local = cs2::read_local_player(proc, off, client_mod->base);

        bool keep_going = cs2::overlay::run_frame(ov, [&] {
            cs2::menu::render(menu_state);
            cs2::esp::render(proc, off, client_mod->base, local, ov.width, ov.height,
                              menu_state.esp_cfg);
        });
        if (!keep_going) break;

        cs2::aim::think(proc, off, client_mod->base, local, ov.width, ov.height,
                         menu_state.aim_cfg);

        Sleep(1); // ~1000fps cap on the think-loop side; overlay vsyncs separately
    }

    cs2::overlay::shutdown(ov);
    return 0;
}
