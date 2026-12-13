// dynamic offsets — CS2 (client.dll) reshuffles these on practically every content
// update, so they are never hardcoded: they live in offsets.cfg next to the exe and
// are reloaded at startup. Regenerate that file each patch with tools/offset_dumper
// (see README.md "per-build derivation").
#pragma once
#include <cstdint>
#include <string>

namespace cs2 {

struct offsets {
    // --- static, client.dll-relative --------------------------------------
    uintptr_t dwEntityList         = 0; // -> CEntitySystem
    uintptr_t dwLocalPlayerPawn    = 0; // -> C_CSPlayerPawn*
    uintptr_t dwLocalPlayerController = 0; // -> CCSPlayerController*
    uintptr_t dwViewMatrix         = 0; // -> float[4][4], VP matrix
    uintptr_t dwGlobalVars         = 0; // -> CGlobalVars* (curtime, etc)

    // --- member offsets (schema fields, dumped per-build) ------------------
    uintptr_t m_iHealth            = 0; // C_BaseEntity
    uintptr_t m_iTeamNum           = 0; // C_BaseEntity
    uintptr_t m_lifeState          = 0; // C_BaseEntity
    uintptr_t m_pGameSceneNode     = 0; // C_BaseEntity -> CGameSceneNode*
    uintptr_t m_vecAbsOrigin       = 0; // CGameSceneNode (relative to node ptr)
    uintptr_t m_modelState         = 0; // CSkeletonInstance -> bone array base (relative to node ptr)
    uintptr_t m_hPlayerPawn        = 0; // CCSPlayerController -> CHandle<C_CSPlayerPawn>
    uintptr_t m_angEyeAngles       = 0; // C_CSPlayerPawn / controller, pitch,yaw,roll floats
    uintptr_t m_iszPlayerName      = 0; // CBasePlayerController, char[128]
    uintptr_t m_pClippingWeapon    = 0; // unused placeholder, kept out of hot path

    bool load(const std::string& cfg_path); // key=value hex lines, '#' comments
    bool sane() const; // every field non-zero after load()
};

} // namespace cs2
