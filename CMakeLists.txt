cmake_minimum_required(VERSION 3.20)
project(cs2_external LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

if (NOT WIN32)
    message(FATAL_ERROR "target is Windows 11 / CS2 (win64) only")
endif()

find_package(imgui CONFIG REQUIRED)

add_executable(cs2_external
    src/main.cpp
    src/memory.cpp
    src/pattern_scan.cpp
    src/offsets.cpp
    src/overlay.cpp
    src/esp.cpp
    src/aimbot.cpp
    src/menu.cpp
)

target_link_libraries(cs2_external PRIVATE
    imgui::imgui
    d3d11
    dxgi
    d3dcompiler
    dwmapi
    psapi
)

target_compile_definitions(cs2_external PRIVATE
    UNICODE _UNICODE WIN32_LEAN_AND_MEAN NOMINMAX
)

add_executable(offset_dumper
    tools/offset_dumper/main.cpp
    src/memory.cpp
    src/pattern_scan.cpp
)
target_compile_definitions(offset_dumper PRIVATE
    UNICODE _UNICODE WIN32_LEAN_AND_MEAN NOMINMAX
)
target_link_libraries(offset_dumper PRIVATE psapi)
