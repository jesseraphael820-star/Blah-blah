#pragma once
#include "memory.hpp"
#include "offsets.hpp"
#include "sdk.hpp"

namespace cs2::aim {

struct config {
    bool aimbot_enabled = false;
    int aim_key = VK_XBUTTON2;   // hold to aim (side mouse button, default)
    float fov_deg = 8.0f;        // target must land within this cone of crosshair
    float smooth = 4.0f;         // 1 = instant snap, higher = slower/humanlike
    bool aim_at_head = true;

    bool triggerbot_enabled = false;
    int trigger_key = VK_XBUTTON1;
    float trigger_radius_px = 4.0f; // crosshair tolerance in screen pixels
};

// call once per frame after esp::render has the entity list fresh. moves the mouse
// (relative SendInput deltas, same as real mouse movement — not a teleport, so it
// composes with in-game sensitivity/raw-input same as a human would) toward the
// best target inside the FOV cone. returns the entity it's tracking, if any.
//
// note on detection: relative-delta aim with smoothing still produces inhumanly
// perfect tracking curvature over many samples (stat analysis of flick consistency
// is what server-side heuristics key on); add randomized jitter/overshoot if this
// needs to survive statistical review, not just a human spectator.
void think(const process& proc, const offsets& off, uintptr_t client_base,
           const local_player& local, int screen_w, int screen_h, const config& cfg);

} // namespace cs2::aim
