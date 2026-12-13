// c++20, windows 11 x64, external process memory access via ReadProcessMemory/WriteProcessMemory
#pragma once
#include <windows.h>
#include <cstdint>
#include <initializer_list>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace cs2 {

struct module_info {
    uintptr_t base = 0;
    size_t size = 0;
};

class process {
public:
    bool attach(std::wstring_view process_name); // finds pid by exe name, OpenProcess with VM_READ|VM_WRITE|QUERY_INFO
    void detach();
    bool attached() const { return handle_ != nullptr; }

    DWORD pid() const { return pid_; }
    HANDLE handle() const { return handle_; }

    // module lookup, caches result
    std::optional<module_info> get_module(std::wstring_view module_name);

    // raw read/write
    bool read_bytes(uintptr_t address, void* out, size_t size) const;
    bool write_bytes(uintptr_t address, const void* data, size_t size) const;

    template <typename T>
    T read(uintptr_t address) const {
        T v{};
        read_bytes(address, &v, sizeof(T));
        return v;
    }

    template <typename T>
    bool write(uintptr_t address, const T& value) const {
        return write_bytes(address, &value, sizeof(T));
    }

    // dumps an entire module's image (as mapped in the remote process) into a local
    // buffer so pattern_scan can run over it without one syscall per byte range.
    std::vector<uint8_t> dump_module(const module_info& mod) const;

    // follows a chain of pointer offsets: *(*(*(base+o0)+o1)+o2)...
    uintptr_t read_chain(uintptr_t base, std::initializer_list<uintptr_t> offsets) const;

private:
    HANDLE handle_ = nullptr;
    DWORD pid_ = 0;
    HWND window_ = nullptr;
};

} // namespace cs2
