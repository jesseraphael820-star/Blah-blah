// transparent, click-through, always-on-top window used as the ESP/menu canvas.
// external cheat: no hooking of CS2's own swapchain, this is a second window
// composited on top by DWM — undetectable by in-game anti-cheat memory scans
// since it never touches the game process, but visible to screen capture /
// screenshot-based reports, so keep it off when streaming/recording if that matters.
#pragma once
#include <windows.h>
#include <d3d11.h>
#include <functional>

namespace cs2::overlay {

struct state {
    HWND hwnd = nullptr;
    ID3D11Device* device = nullptr;
    ID3D11DeviceContext* context = nullptr;
    IDXGISwapChain* swapchain = nullptr;
    ID3D11RenderTargetView* rtv = nullptr;
    int width = 0, height = 0;
};

// finds CS2's window, sizes/positions the overlay to match it, inits D3D11 + ImGui.
bool init(state& s, const wchar_t* target_window_title = L"Counter-Strike 2");
void shutdown(state& s);

// pumps Win32 messages, tracks the target window (follow it if moved/resized),
// then calls draw_fn() between ImGui NewFrame/Render for the caller's own ImGui calls.
// returns false once the overlay should close (WM_QUIT or target window gone).
bool run_frame(state& s, const std::function<void()>& draw_fn);

} // namespace cs2::overlay
