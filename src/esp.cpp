#include "esp.hpp"
#include <imgui.h>
#include <cstdio>

namespace cs2::esp {

namespace {

// feet + head world->screen gives box height/width for free, same trick every
// public source-engine ESP uses since CS:GO.
void draw_entity(const entity& e, const view_matrix& vp, int w, int h, const config& cfg) {
    vec3 feet = e.origin;
    auto screen_head = world_to_screen(e.head, vp, w, h);
    auto screen_feet = world_to_screen(feet, vp, w, h);
    if (!screen_head || !screen_feet) return;

    const float box_h = screen_feet->y - screen_head->y;
    if (box_h < 4.f || box_h > h * 1.5f) return; // sanity: offscreen/garbage read
    const float box_w = box_h * 0.45f;
    const float x0 = screen_feet->x - box_w / 2.f, x1 = screen_feet->x + box_w / 2.f;
    const float y0 = screen_head->y, y1 = screen_feet->y;

    ImDrawList* dl = ImGui::GetBackgroundDrawList();
    const ImU32 col = e.tm == team::t ? IM_COL32(235, 64, 52, 255) : IM_COL32(64, 156, 235, 255);

    if (cfg.boxes) {
        dl->AddRect(ImVec2(x0, y0), ImVec2(x1, y1), col, 0.f, 0, 1.5f);
    }
    if (cfg.health_bar) {
        const float hb_x = x0 - 6.f;
        const float fill = y1 - (y1 - y0) * (e.health / 100.f);
        dl->AddLine(ImVec2(hb_x, y0), ImVec2(hb_x, y1), IM_COL32(40, 40, 40, 200), 3.f);
        dl->AddLine(ImVec2(hb_x, fill), ImVec2(hb_x, y1), IM_COL32(72, 220, 90, 255), 3.f);
    }
    if (cfg.names) {
        char buf[64];
        std::snprintf(buf, sizeof(buf), "[%d hp]", e.health);
        dl->AddText(ImVec2(x0, y0 - 14.f), col, buf);
    }
    if (cfg.distance) {
        char buf[32];
        std::snprintf(buf, sizeof(buf), "%.0fm", e.distance / 39.37f); // units -> meters
        dl->AddText(ImVec2(x0, y1 + 2.f), IM_COL32(255, 255, 255, 220), buf);
    }
    if (cfg.snaplines) {
        dl->AddLine(ImVec2(w / 2.f, 0.f), ImVec2(screen_feet->x, screen_feet->y), col, 1.f);
    }
}

} // namespace

void render(const process& proc, const offsets& off, uintptr_t client_base,
            const local_player& local, int screen_w, int screen_h, const config& cfg) {
    if (!cfg.enabled || !local.alive) return;

    view_matrix vp = read_view_matrix(proc, off, client_base);
    auto entities = read_entities(proc, off, client_base, local);

    for (auto& e : entities) {
        e.distance = distance3(local.eye_pos, e.origin);
        draw_entity(e, vp, screen_w, screen_h, cfg);
    }
}

} // namespace cs2::esp
