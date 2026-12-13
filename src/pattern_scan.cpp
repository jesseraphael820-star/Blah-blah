#include "pattern_scan.hpp"
#include <charconv>

namespace cs2::pattern {

std::vector<byte_token> parse(std::string_view ida_pattern) {
    std::vector<byte_token> out;
    size_t i = 0;
    while (i < ida_pattern.size()) {
        while (i < ida_pattern.size() && ida_pattern[i] == ' ') ++i;
        if (i >= ida_pattern.size()) break;

        size_t start = i;
        while (i < ida_pattern.size() && ida_pattern[i] != ' ') ++i;
        std::string_view tok = ida_pattern.substr(start, i - start);

        if (tok == "?" || tok == "??") {
            out.push_back({0, true});
        } else {
            uint8_t v = 0;
            std::from_chars(tok.data(), tok.data() + tok.size(), v, 16);
            out.push_back({v, false});
        }
    }
    return out;
}

std::optional<size_t> find(std::span<const uint8_t> buf, const std::vector<byte_token>& pattern) {
    if (pattern.empty() || buf.size() < pattern.size()) return std::nullopt;
    const size_t last = buf.size() - pattern.size();
    for (size_t i = 0; i <= last; ++i) {
        bool ok = true;
        for (size_t j = 0; j < pattern.size(); ++j) {
            if (!pattern[j].wildcard && buf[i + j] != pattern[j].value) { ok = false; break; }
        }
        if (ok) return i;
    }
    return std::nullopt;
}

std::optional<size_t> find(std::span<const uint8_t> buf, std::string_view ida_pattern) {
    return find(buf, parse(ida_pattern));
}

} // namespace cs2::pattern
