#pragma once
#include "esp.hpp"
#include "aimbot.hpp"

namespace cs2::menu {

struct state {
    bool visible = true;
    esp::config esp_cfg{};
    aim::config aim_cfg{};
};

// toggled with INSERT; draws an ImGui window, call inside overlay::run_frame's draw_fn.
void render(state& s);

} // namespace cs2::menu
