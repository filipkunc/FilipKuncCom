// Sample native host. ironjump.h comes from blood build --emit-header.
#include "ironjump.h"
#include <array>
#include <cmath>
#include <cstdio>
#include <iterator>

int main() {
    // The ball stays on its own platform, clear of the two falling crates.
    constexpr float level[] = {
        224, 144,                      // ball
        1,   0,  64, 32, 32, 0, 0,     // lower crate
        1,   0,  32, 32, 32, 0, 0,     // upper crate
        0, 192, 176, 96, 32, 0, 0,     // platform
    };
    std::array<float, 9 + 3 * 3> frame{};
    auto game = ij_load(level, std::size(level), false, frame.data(), frame.size());
    if (!game) return 1;
    const bool advanced = ij_tick(game, 0, false, frame.data(), frame.size());
    const bool released = ij_free(game);
    if (!advanced || !released) return 2;

    // Compare the full update above to tick one of the isolated experiment.
    std::array<float, 2 * 4> trace{};
    ij_compare(false, 0, trace.data(), trace.size());
    const float lower = frame[9 + 1], upper = frame[9 + 3 + 1];
    const float gap = trace[7] - trace[6] - 32;
    std::printf("Upper %.2f, lower %.2f, snapshot gap %.2f\n", upper, lower, gap);
    return std::abs(upper - trace[4]) < 0.0001f &&
           std::abs(lower - trace[5]) < 0.0001f &&
           std::abs(gap - 0.22f) < 0.0001f ? 0 : 3;
}
