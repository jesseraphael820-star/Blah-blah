// c++20, windows x64 — IDA-style byte pattern parsing + scanning over a flat buffer
#pragma once
#include <cstdint>
#include <optional>
#include <span>
#include <string_view>
#include <vector>

namespace cs2::pattern {

struct byte_token {
    uint8_t value = 0;
    bool wildcard = true;
};

// parses "48 8B 05 ? ? ? ? 48 8D" / "48 8B 05 ?? ?? ?? ?? 48 8D" into tokens
std::vector<byte_token> parse(std::string_view ida_pattern);

// returns offset (into buf) of first match, or nullopt
std::optional<size_t> find(std::span<const uint8_t> buf, const std::vector<byte_token>& pattern);

// convenience: parse + find in one call
std::optional<size_t> find(std::span<const uint8_t> buf, std::string_view ida_pattern);

} // namespace cs2::pattern
