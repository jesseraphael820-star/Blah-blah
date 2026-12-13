#include "offsets.hpp"
#include <fstream>
#include <sstream>
#include <unordered_map>

namespace cs2 {

bool offsets::load(const std::string& cfg_path) {
    std::ifstream f(cfg_path);
    if (!f.is_open()) return false;

    std::unordered_map<std::string, uintptr_t> kv;
    std::string line;
    while (std::getline(f, line)) {
        if (line.empty() || line[0] == '#') continue;
        auto eq = line.find('=');
        if (eq == std::string::npos) continue;

        std::string key = line.substr(0, eq);
        std::string val = line.substr(eq + 1);
        while (!key.empty() && key.back() == ' ') key.pop_back();
        size_t start = val.find_first_not_of(" \t");
        if (start == std::string::npos) continue;
        val = val.substr(start);

        kv[key] = static_cast<uintptr_t>(std::stoull(val, nullptr, 16));
    }

#define LOAD(name) if (auto it = kv.find(#name); it != kv.end()) name = it->second
    LOAD(dwEntityList);
    LOAD(dwLocalPlayerPawn);
    LOAD(dwLocalPlayerController);
    LOAD(dwViewMatrix);
    LOAD(dwGlobalVars);
    LOAD(m_iHealth);
    LOAD(m_iTeamNum);
    LOAD(m_lifeState);
    LOAD(m_pGameSceneNode);
    LOAD(m_vecAbsOrigin);
    LOAD(m_modelState);
    LOAD(m_hPlayerPawn);
    LOAD(m_angEyeAngles);
    LOAD(m_iszPlayerName);
#undef LOAD
    return true;
}

bool offsets::sane() const {
    return dwEntityList && dwLocalPlayerPawn && dwLocalPlayerController && dwViewMatrix &&
           m_iHealth && m_iTeamNum && m_pGameSceneNode && m_vecAbsOrigin && m_hPlayerPawn &&
           m_angEyeAngles;
}

} // namespace cs2
