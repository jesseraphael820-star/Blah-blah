#include "menu.hpp"
#include <imgui.h>
#include <windows.h>

namespace cs2::menu {

void render(state& s) {
    static bool insert_was_down = false;
    const bool insert_down = GetAsyncKeyState(VK_INSERT) & 0x8000;
    if (insert_down && !insert_was_down) s.visible = !s.visible;
    insert_was_down = insert_down;

    if (!s.visible) return;

    ImGui::SetNextWindowSize(ImVec2(300, 0), ImGuiCond_FirstUseEver);
    ImGui::Begin("cs2_external", &s.visible, ImGuiWindowFlags_NoCollapse);

    if (ImGui::CollapsingHeader("ESP", ImGuiTreeNodeFlags_DefaultOpen)) {
        ImGui::Checkbox("enabled", &s.esp_cfg.enabled);
        ImGui::Checkbox("boxes", &s.esp_cfg.boxes);
        ImGui::Checkbox("health bar", &s.esp_cfg.health_bar);
        ImGui::Checkbox("health text", &s.esp_cfg.names);
        ImGui::Checkbox("distance", &s.esp_cfg.distance);
        ImGui::Checkbox("snaplines", &s.esp_cfg.snaplines);
    }

    if (ImGui::CollapsingHeader("Aimbot", ImGuiTreeNodeFlags_DefaultOpen)) {
        ImGui::Checkbox("enabled##aim", &s.aim_cfg.aimbot_enabled);
        ImGui::SliderFloat("fov", &s.aim_cfg.fov_deg, 1.f, 30.f, "%.1f deg");
        ImGui::SliderFloat("smooth", &s.aim_cfg.smooth, 1.f, 15.f, "%.1f");
        ImGui::Checkbox("aim at head", &s.aim_cfg.aim_at_head);
        ImGui::Text("hold key: XBUTTON2 (side mouse button)");
    }

    if (ImGui::CollapsingHeader("Triggerbot", ImGuiTreeNodeFlags_DefaultOpen)) {
        ImGui::Checkbox("enabled##trig", &s.aim_cfg.triggerbot_enabled);
        ImGui::SliderFloat("radius px", &s.aim_cfg.trigger_radius_px, 1.f, 20.f, "%.1f");
        ImGui::Text("hold key: XBUTTON1");
    }

    ImGui::Separator();
    ImGui::TextDisabled("INSERT to toggle menu");
    ImGui::End();
}

} // namespace cs2::menu
