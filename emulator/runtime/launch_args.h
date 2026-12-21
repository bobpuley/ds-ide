#pragma once
// Launch arguments after the transport argument (FR-DEV-53):
//   effect_emu <socket-path | --tcp> [--board-version <NAME>]
// Parsed in main() before the effect starts. Header-only so unit tests can
// call it with their own argv.

#include "emulator_state.h"

#include <cstdio>
#include <cstring>

namespace daisy_emu {

// libDaisy v9 DaisySeed::BoardVersion names, in declaration order: the index
// is the enum value (daisy_seed_class.h static_asserts the count).
inline constexpr const char* kBoardVersionNames[] = {
    "DAISY_SEED", "DAISY_SEED_1_1", "DAISY_SEED_2_DFM", "DAISY_SEED_1_2", "DAISY_SEED_3",
};
inline constexpr int kBoardVersionCount =
    static_cast<int>(sizeof(kBoardVersionNames) / sizeof(kBoardVersionNames[0]));

// Enum index for a board version name, or -1 if unknown.
inline int board_version_index(const char* name) {
    if (!name) return -1;
    for (int i = 0; i < kBoardVersionCount; ++i)
        if (std::strcmp(name, kBoardVersionNames[i]) == 0) return i;
    return -1;
}

// Unknown options and values are ignored (with a stderr note for an unknown
// board name) so an older/newer extension never stops the emulator starting.
inline void apply_launch_args(int argc, char* argv[]) {
    for (int i = 1; i + 1 < argc; ++i) {
        if (std::strcmp(argv[i], "--board-version") != 0) continue;
        const int idx = board_version_index(argv[i + 1]);
        if (idx >= 0) {
            g_state.board_version.store(idx);
        } else {
            std::fprintf(stderr, "[daisy-emu] unknown --board-version '%s', keeping %s\n",
                         argv[i + 1], kBoardVersionNames[g_state.board_version.load()]);
        }
        ++i;
    }
}

}  // namespace daisy_emu
