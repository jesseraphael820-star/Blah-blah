#include "memory.hpp"
#include <tlhelp32.h>
#include <psapi.h>
#include <algorithm>
#include <cwctype>

namespace cs2 {

bool process::attach(std::wstring_view process_name) {
    detach();

    HANDLE snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (snap == INVALID_HANDLE_VALUE) return false;

    PROCESSENTRY32W entry{};
    entry.dwSize = sizeof(entry);
    DWORD found_pid = 0;

    if (Process32FirstW(snap, &entry)) {
        do {
            if (process_name == entry.szExeFile) {
                found_pid = entry.th32ProcessID;
                break;
            }
        } while (Process32NextW(snap, &entry));
    }
    CloseHandle(snap);
    if (!found_pid) return false;

    // PROCESS_VM_READ | PROCESS_VM_WRITE | PROCESS_VM_OPERATION | PROCESS_QUERY_INFORMATION
    HANDLE h = OpenProcess(PROCESS_VM_READ | PROCESS_VM_WRITE | PROCESS_VM_OPERATION |
                               PROCESS_QUERY_INFORMATION,
                           FALSE, found_pid);
    if (!h) return false;

    handle_ = h;
    pid_ = found_pid;
    return true;
}

void process::detach() {
    if (handle_) { CloseHandle(handle_); handle_ = nullptr; }
    pid_ = 0;
}

std::optional<module_info> process::get_module(std::wstring_view module_name) {
    if (!handle_) return std::nullopt;

    HMODULE mods[1024];
    DWORD needed = 0;
    if (!EnumProcessModulesEx(handle_, mods, sizeof(mods), &needed, LIST_MODULES_ALL))
        return std::nullopt;

    const DWORD count = needed / sizeof(HMODULE);
    for (DWORD i = 0; i < count; ++i) {
        wchar_t name[MAX_PATH]{};
        if (!GetModuleBaseNameW(handle_, mods[i], name, MAX_PATH)) continue;

        std::wstring lname = name, target = std::wstring(module_name);
        std::transform(lname.begin(), lname.end(), lname.begin(), ::towlower);
        std::transform(target.begin(), target.end(), target.begin(), ::towlower);
        if (lname != target) continue;

        MODULEINFO mi{};
        if (!GetModuleInformation(handle_, mods[i], &mi, sizeof(mi))) continue;

        return module_info{ reinterpret_cast<uintptr_t>(mi.lpBaseOfDll), mi.SizeOfImage };
    }
    return std::nullopt;
}

bool process::read_bytes(uintptr_t address, void* out, size_t size) const {
    if (!handle_ || !address) return false;
    SIZE_T read = 0;
    return ReadProcessMemory(handle_, reinterpret_cast<LPCVOID>(address), out, size, &read) &&
           read == size;
}

bool process::write_bytes(uintptr_t address, const void* data, size_t size) const {
    if (!handle_ || !address) return false;
    SIZE_T written = 0;
    return WriteProcessMemory(handle_, reinterpret_cast<LPVOID>(address), data, size, &written) &&
           written == size;
}

std::vector<uint8_t> process::dump_module(const module_info& mod) const {
    std::vector<uint8_t> buf(mod.size);
    // best-effort: some pages (PAGE_NOACCESS/guard) may fail; those stay zeroed,
    // which only risks a missed pattern match there, never a crash.
    size_t chunk = 0x10000;
    for (size_t off = 0; off < mod.size; off += chunk) {
        size_t n = std::min(chunk, mod.size - off);
        read_bytes(mod.base + off, buf.data() + off, n);
    }
    return buf;
}

uintptr_t process::read_chain(uintptr_t base, std::initializer_list<uintptr_t> offsets) const {
    uintptr_t cur = base;
    for (uintptr_t off : offsets) {
        cur = read<uintptr_t>(cur + off);
        if (!cur) return 0;
    }
    return cur;
}

} // namespace cs2
