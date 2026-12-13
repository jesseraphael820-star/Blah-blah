cmake_minimum_required(VERSION 3.20)
project(cs2_external LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

if (NOT WIN32)
    message(FATAL_ERROR "target is Windows 11 / CS2 (win64) only")
endif()

# two ways to get ImGui: vcpkg manifest (MSVC path, see vcpkg.json) or a plain
# source checkout for a mingw-w64 cross-build — set -DIMGUI_SRC_DIR=/path/to/imgui
# to use the latter instead of find_package.
if (IMGUI_SRC_DIR)
    add_library(imgui_vendored STATIC
        ${IMGUI_SRC_DIR}/imgui.cpp
        ${IMGUI_SRC_DIR}/imgui_draw.cpp
        ${IMGUI_SRC_DIR}/imgui_tables.cpp
        ${IMGUI_SRC_DIR}/imgui_widgets.cpp
        ${IMGUI_SRC_DIR}/imgui_demo.cpp
        ${IMGUI_SRC_DIR}/backends/imgui_impl_win32.cpp
        ${IMGUI_SRC_DIR}/backends/imgui_impl_dx11.cpp
    )
    target_include_directories(imgui_vendored PUBLIC ${IMGUI_SRC_DIR} ${IMGUI_SRC_DIR}/backends)
    add_library(imgui::imgui ALIAS imgui_vendored)
else()
    find_package(imgui CONFIG REQUIRED)
endif()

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
