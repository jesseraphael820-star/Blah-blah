#include "overlay.hpp"
#include <imgui.h>
#include <imgui_impl_win32.h>
#include <imgui_impl_dx11.h>
#include <dwmapi.h>

// imgui_impl_win32.h intentionally omits this declaration (#if 0'd out, to avoid
// forcing <windows.h> on callers that don't need it) — every app using the win32
// backend copies it in verbatim, per that header's own comment.
extern IMGUI_IMPL_API LRESULT ImGui_ImplWin32_WndProcHandler(HWND hWnd, UINT msg, WPARAM wParam,
                                                               LPARAM lParam);

namespace cs2::overlay {

namespace {

HWND g_target = nullptr;

LRESULT CALLBACK wnd_proc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
    if (ImGui_ImplWin32_WndProcHandler(hwnd, msg, wp, lp)) return true;
    if (msg == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcW(hwnd, msg, wp, lp);
}

bool create_device(state& s) {
    DXGI_SWAP_CHAIN_DESC sd{};
    sd.BufferCount = 2;
    sd.BufferDesc.Format = DXGI_FORMAT_R8G8B8A8_UNORM;
    sd.BufferUsage = DXGI_USAGE_RENDER_TARGET_OUTPUT;
    sd.OutputWindow = s.hwnd;
    sd.SampleDesc.Count = 1;
    sd.Windowed = TRUE;
    sd.SwapEffect = DXGI_SWAP_EFFECT_DISCARD;

    UINT flags = 0;
    D3D_FEATURE_LEVEL level;
    HRESULT hr = D3D11CreateDeviceAndSwapChain(
        nullptr, D3D_DRIVER_TYPE_HARDWARE, nullptr, flags, nullptr, 0, D3D11_SDK_VERSION,
        &sd, &s.swapchain, &s.device, &level, &s.context);
    if (FAILED(hr)) return false;

    ID3D11Texture2D* back_buffer = nullptr;
    s.swapchain->GetBuffer(0, __uuidof(ID3D11Texture2D), reinterpret_cast<void**>(&back_buffer));
    s.device->CreateRenderTargetView(back_buffer, nullptr, &s.rtv);
    back_buffer->Release();
    return true;
}

} // namespace

bool init(state& s, const wchar_t* target_window_title) {
    g_target = FindWindowW(nullptr, target_window_title);
    if (!g_target) return false; // CS2 not running / wrong title — launch it first

    RECT r{};
    GetWindowRect(g_target, &r);
    s.width = r.right - r.left;
    s.height = r.bottom - r.top;

    WNDCLASSEXW wc{};
    wc.cbSize = sizeof(wc);
    wc.lpfnWndProc = wnd_proc;
    wc.hInstance = GetModuleHandleW(nullptr);
    wc.lpszClassName = L"cs2_overlay_wndclass";
    RegisterClassExW(&wc);

    // WS_EX_LAYERED + WS_EX_TRANSPARENT: click-through, composited by DWM on top of
    // the game; WS_EX_TOOLWINDOW keeps it off the taskbar/alt-tab.
    s.hwnd = CreateWindowExW(
        WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOPMOST | WS_EX_TOOLWINDOW,
        wc.lpszClassName, L"", WS_POPUP,
        r.left, r.top, s.width, s.height,
        nullptr, nullptr, wc.hInstance, nullptr);
    if (!s.hwnd) return false;

    SetLayeredWindowAttributes(s.hwnd, RGB(0, 0, 0), 0, LWA_COLORKEY);
    ShowWindow(s.hwnd, SW_SHOW);

    MARGINS margins{-1, -1, -1, -1};
    DwmExtendFrameIntoClientArea(s.hwnd, &margins);

    if (!create_device(s)) return false;

    IMGUI_CHECKVERSION();
    ImGui::CreateContext();
    ImGui::GetIO().IniFilename = nullptr;
    ImGui_ImplWin32_Init(s.hwnd);
    ImGui_ImplDX11_Init(s.device, s.context);
    return true;
}

void shutdown(state& s) {
    ImGui_ImplDX11_Shutdown();
    ImGui_ImplWin32_Shutdown();
    ImGui::DestroyContext();
    if (s.rtv) s.rtv->Release();
    if (s.swapchain) s.swapchain->Release();
    if (s.context) s.context->Release();
    if (s.device) s.device->Release();
    if (s.hwnd) DestroyWindow(s.hwnd);
}

bool run_frame(state& s, const std::function<void()>& draw_fn) {
    MSG msg;
    while (PeekMessageW(&msg, nullptr, 0, 0, PM_REMOVE)) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
        if (msg.message == WM_QUIT) return false;
    }

    if (!IsWindow(g_target)) return false; // CS2 closed

    // follow the game window so the overlay stays pixel-aligned if it moves/resizes
    RECT r{};
    GetWindowRect(g_target, &r);
    const int w = r.right - r.left, h = r.bottom - r.top;
    if (w != s.width || h != s.height || true) {
        SetWindowPos(s.hwnd, HWND_TOPMOST, r.left, r.top, w, h, SWP_NOACTIVATE);
        s.width = w;
        s.height = h;
    }

    ImGui_ImplDX11_NewFrame();
    ImGui_ImplWin32_NewFrame();
    ImGui::NewFrame();

    draw_fn();

    ImGui::Render();
    const float clear[4] = {0, 0, 0, 0};
    s.context->OMSetRenderTargets(1, &s.rtv, nullptr);
    s.context->ClearRenderTargetView(s.rtv, clear);
    ImGui_ImplDX11_RenderDrawData(ImGui::GetDrawData());
    s.swapchain->Present(1, 0);
    return true;
}

} // namespace cs2::overlay
