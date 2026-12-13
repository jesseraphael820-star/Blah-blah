#include "aimbot.hpp"
#include <algorithm>
#include <cmath>
#include <limits>

namespace cs2::aim {

namespace {

constexpr float kPi = 3.14159265358979323846f;

float normalize_yaw(float a) {
    while (a > 180.f) a -= 360.f;
    while (a < -180.f) a += 360.f;
    return a;
}

// world-space aim vector -> delta pitch/yaw from current eye angles
vec3 calc_angle_delta(const vec3& eye, const vec3& target, const vec3& cur_angles) {
    const float dx = target.x - eye.x, dy = target.y - eye.y, dz = target.z - eye.z;
    const float dist_2d = std::sqrt(dx * dx + dy * dy);

    const float want_yaw = std::atan2(dy, dx) * 180.f / kPi;
    const float want_pitch = -std::atan2(dz, dist_2d) * 180.f / kPi;

    return { normalize_yaw(want_pitch - cur_angles.x), normalize_yaw(want_yaw - cur_angles.y), 0.f };
}

void send_mouse_delta(int dx, int dy) {
    INPUT in{};
    in.type = INPUT_MOUSE;
    in.mi.dwFlags = MOUSEEVENTF_MOVE;
    in.mi.dx = dx;
    in.mi.dy = dy;
    SendInput(1, &in, sizeof(INPUT));
}

void send_click() {
    INPUT down{}, up{};
    down.type = up.type = INPUT_MOUSE;
    down.mi.dwFlags = MOUSEEVENTF_LEFTDOWN;
    up.mi.dwFlags = MOUSEEVENTF_LEFTUP;
    SendInput(1, &down, sizeof(INPUT));
    SendInput(1, &up, sizeof(INPUT));
}

} // namespace

void think(const process& proc, const offsets& off, uintptr_t client_base,
           const local_player& local, int screen_w, int screen_h, const config& cfg) {
    if (!local.alive) return;

    const bool aim_held = cfg.aimbot_enabled && (GetAsyncKeyState(cfg.aim_key) & 0x8000);
    const bool trigger_held = cfg.triggerbot_enabled && (GetAsyncKeyState(cfg.trigger_key) & 0x8000);
    if (!aim_held && !trigger_held) return;

    view_matrix vp = read_view_matrix(proc, off, client_base);
    auto entities = read_entities(proc, off, client_base, local);
    if (entities.empty()) return;

    const vec2 crosshair{ screen_w / 2.f, screen_h / 2.f };

    const entity* best = nullptr;
    float best_dist_px = std::numeric_limits<float>::max();

    for (auto& e : entities) {
        const vec3& aim_point = cfg.aim_at_head ? e.head : e.origin;
        auto sp = world_to_screen(aim_point, vp, screen_w, screen_h);
        if (!sp) continue;

        const float dx = sp->x - crosshair.x, dy = sp->y - crosshair.y;
        const float dist_px = std::sqrt(dx * dx + dy * dy);

        // convert the configured FOV cone (degrees) to an approximate on-screen
        // pixel radius using the vertical half-FOV implied by the view matrix's
        // projection term; close enough for target gating purposes.
        const float fov_radius_px = std::tan(cfg.fov_deg * kPi / 180.f) * (screen_h / 2.f);
        if (dist_px > fov_radius_px) continue;

        if (dist_px < best_dist_px) { best_dist_px = dist_px; best = &e; }
    }
    if (!best) return;

    if (trigger_held && best_dist_px <= cfg.trigger_radius_px) {
        send_click();
    }

    if (aim_held) {
        const vec3& aim_point = cfg.aim_at_head ? best->head : best->origin;
        vec3 delta = calc_angle_delta(local.eye_pos, aim_point, local.eye_angles);

        // smoothing divides the correction across frames instead of snapping;
        // convert degrees to a mouse-delta approximation assuming default
        // sensitivity/raw-input scaling — tune kDegPerCount against your own
        // in-game sensitivity + m_yaw/m_pitch cvars for an exact 1:1 mapping.
        constexpr float kDegPerCount = 0.022f;
        const int dx = static_cast<int>((delta.y / kDegPerCount) / std::max(cfg.smooth, 1.f));
        const int dy = static_cast<int>((-delta.x / kDegPerCount) / std::max(cfg.smooth, 1.f));
        if (dx || dy) send_mouse_delta(dx, dy);
    }
}

} // namespace cs2::aim
