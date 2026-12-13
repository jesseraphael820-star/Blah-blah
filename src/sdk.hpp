// source2/cs2 entity-list walk + world-to-screen math
#pragma once
#include "memory.hpp"
#include "offsets.hpp"
#include <cmath>
#include <optional>
#include <string>
#include <vector>

namespace cs2 {

struct vec3 { float x = 0, y = 0, z = 0; };
struct vec2 { float x = 0, y = 0; };

struct view_matrix {
    float m[4][4];
};

enum class team : int { none = 0, spectator = 1, t = 2, ct = 3 };

struct entity {
    uintptr_t pawn_addr = 0;
    vec3 origin;
    vec3 head;      // approximated head position (origin + eye-height offset)
    int health = 0;
    team tm = team::none;
    bool alive = false;
    std::wstring name;
    float distance = 0.f; // filled in by caller relative to local player
};

// local player pawn's eye position + view angles, used as the aim/trigger reference
struct local_player {
    uintptr_t pawn_addr = 0;
    uintptr_t controller_addr = 0;
    vec3 eye_pos;
    vec3 eye_angles; // pitch, yaw, roll (degrees)
    team tm = team::none;
    bool alive = false;
};

// standard source-engine WVP projection: clip = M * vec4(world,1); screen = clip.xy / clip.w
inline std::optional<vec2> world_to_screen(const vec3& world, const view_matrix& vp,
                                            int screen_w, int screen_h) {
    const float cx = vp.m[0][0] * world.x + vp.m[0][1] * world.y + vp.m[0][2] * world.z + vp.m[0][3];
    const float cy = vp.m[1][0] * world.x + vp.m[1][1] * world.y + vp.m[1][2] * world.z + vp.m[1][3];
    const float cw = vp.m[3][0] * world.x + vp.m[3][1] * world.y + vp.m[3][2] * world.z + vp.m[3][3];
    if (cw < 0.001f) return std::nullopt; // behind camera

    vec2 out;
    out.x = (screen_w / 2.f) * (1.f + cx / cw);
    out.y = (screen_h / 2.f) * (1.f - cy / cw);
    return out;
}

inline float distance3(const vec3& a, const vec3& b) {
    const float dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
    return std::sqrt(dx * dx + dy * dy + dz * dz);
}

// reads CGameSceneNode::m_vecAbsOrigin for a pawn via its scene-node pointer
inline vec3 read_origin(const process& proc, const offsets& off, uintptr_t pawn) {
    uintptr_t node = proc.read<uintptr_t>(pawn + off.m_pGameSceneNode);
    if (!node) return {};
    return proc.read<vec3>(node + off.m_vecAbsOrigin);
}

// m_iTeamNum is a single schema byte in CS2 (uint8), not a 4-byte int — reading it
// as team/int32 would pull in 3 bytes of adjacent garbage.
inline team read_team(const process& proc, uintptr_t ent, uintptr_t off_team) {
    return static_cast<team>(proc.read<uint8_t>(ent + off_team));
}

inline view_matrix read_view_matrix(const process& proc, const offsets& off, uintptr_t client_base) {
    return proc.read<view_matrix>(client_base + off.dwViewMatrix);
}

inline local_player read_local_player(const process& proc, const offsets& off, uintptr_t client_base) {
    local_player lp;
    lp.pawn_addr = proc.read<uintptr_t>(client_base + off.dwLocalPlayerPawn);
    lp.controller_addr = proc.read<uintptr_t>(client_base + off.dwLocalPlayerController);
    if (!lp.pawn_addr) return lp;

    lp.eye_pos = read_origin(proc, off, lp.pawn_addr);
    lp.eye_pos.z += 64.f; // approx eye height above feet origin, CS2 player capsule
    lp.eye_angles = proc.read<vec3>(lp.pawn_addr + off.m_angEyeAngles);
    lp.tm = read_team(proc, lp.pawn_addr, off.m_iTeamNum);
    lp.alive = proc.read<uint8_t>(lp.pawn_addr + off.m_lifeState) == 0;
    return lp;
}

// walks CEntitySystem's entity list: dwEntityList -> chunks of 512 entries, each a
// pointer to C_BaseEntity; CS2 stores it as a 2-level sparse array (64 chunks * 512).
inline std::vector<entity> read_entities(const process& proc, const offsets& off,
                                          uintptr_t client_base, const local_player& local) {
    std::vector<entity> out;
    uintptr_t entity_list = proc.read<uintptr_t>(client_base + off.dwEntityList);
    if (!entity_list) return out;

    constexpr int kMaxEntities = 64 * 512;
    for (int i = 0; i < kMaxEntities; ++i) {
        uintptr_t chunk = proc.read<uintptr_t>(entity_list + 8 * (i >> 9) + 16);
        if (!chunk) continue;
        uintptr_t ent = proc.read<uintptr_t>(chunk + 120 * (i & 0x1FF));
        if (!ent || ent == local.pawn_addr) continue;

        int32_t health = proc.read<int32_t>(ent + off.m_iHealth);
        if (health <= 0 || health > 100) continue; // cheap liveness pre-filter

        team tm = read_team(proc, ent, off.m_iTeamNum);
        if (tm == local.tm || tm == team::none) continue; // only report enemies

        entity e;
        e.pawn_addr = ent;
        e.health = health;
        e.tm = tm;
        e.alive = proc.read<uint8_t>(ent + off.m_lifeState) == 0;
        if (!e.alive) continue;

        e.origin = read_origin(proc, off, ent);
        e.head = e.origin;
        e.head.z += 72.f; // approx head height above feet, tune against m_modelState bone 6 for accuracy
        out.push_back(std::move(e));
    }
    return out;
}

} // namespace cs2
