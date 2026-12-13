#pragma once
#include "memory.hpp"
#include "offsets.hpp"
#include "sdk.hpp"

namespace cs2::esp {

struct config {
    bool enabled = true;
    bool boxes = true;
    bool health_bar = true;
    bool names = true;
    bool distance = true;
    bool snaplines = false;
};

// reads entities + draws ESP via the current ImGui frame's foreground draw list.
// call between overlay::run_frame's ImGui::NewFrame and Render (draw_fn body).
void render(const process& proc, const offsets& off, uintptr_t client_base,
            const local_player& local, int screen_w, int screen_h, const config& cfg);

} // namespace cs2::esp
