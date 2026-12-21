// FR-DEV-53: DaisySeed::BoardVersion / CheckBoardVersion() and the
// `--board-version <NAME>` launch argument the extension passes from the
// ds-ide.boardVersion setting.

#include "daisy/daisy_seed_class.h"
#include "emulator_state.h"
#include "launch_args.h"

#include <cstdio>
#include <type_traits>

namespace daisy_emu { EmulatorState g_state; }

static int failures = 0;
#define CHECK(cond, msg) do { \
    if (!(cond)) { std::printf("  FAIL  %s\n", msg); ++failures; } \
    else         { std::printf("  PASS  %s\n", msg); } \
} while (0)

using BV = daisy::DaisySeed::BoardVersion;

static BV launch_with(const char* value) {
    daisy_emu::g_state.board_version.store(static_cast<int>(BV::DAISY_SEED_1_1));
    const char* argv[] = {"effect_emu", "/tmp/x.sock", "--board-version", value};
    daisy_emu::apply_launch_args(4, const_cast<char**>(argv));
    daisy::DaisySeed hw;
    return hw.CheckBoardVersion();
}

int main() {
    std::printf("=== BoardVersion / CheckBoardVersion (FR-DEV-53) ===\n\n");

    static_assert(std::is_enum<BV>::value && !std::is_convertible<BV, int>::value,
                  "BoardVersion is an enum class, as in v9");
    // v9 declaration order.
    CHECK(static_cast<int>(BV::DAISY_SEED) == 0, "DAISY_SEED is the first value");
    CHECK(static_cast<int>(BV::DAISY_SEED_1_1) == 1, "DAISY_SEED_1_1 is the second value");
    CHECK(static_cast<int>(BV::DAISY_SEED_2_DFM) == 2, "DAISY_SEED_2_DFM is the third value");
    CHECK(static_cast<int>(BV::DAISY_SEED_1_2) == 3, "DAISY_SEED_1_2 is the fourth value");
    CHECK(static_cast<int>(BV::DAISY_SEED_3) == 4, "DAISY_SEED_3 is the fifth value");

    {
        daisy::DaisySeed hw;
        CHECK(hw.CheckBoardVersion() == BV::DAISY_SEED_1_1,
              "with no launch argument CheckBoardVersion() returns DAISY_SEED_1_1");
    }

    CHECK(launch_with("DAISY_SEED") == BV::DAISY_SEED, "--board-version DAISY_SEED");
    CHECK(launch_with("DAISY_SEED_1_1") == BV::DAISY_SEED_1_1, "--board-version DAISY_SEED_1_1");
    CHECK(launch_with("DAISY_SEED_2_DFM") == BV::DAISY_SEED_2_DFM, "--board-version DAISY_SEED_2_DFM");
    CHECK(launch_with("DAISY_SEED_1_2") == BV::DAISY_SEED_1_2, "--board-version DAISY_SEED_1_2");
    CHECK(launch_with("DAISY_SEED_3") == BV::DAISY_SEED_3, "--board-version DAISY_SEED_3");
    CHECK(launch_with("DAISY_PATCH") == BV::DAISY_SEED_1_1,
          "an unknown name keeps the default DAISY_SEED_1_1");

    {
        daisy_emu::g_state.board_version.store(static_cast<int>(BV::DAISY_SEED_3));
        const char* argv[] = {"effect_emu", "--tcp", "--board-version"};
        daisy_emu::apply_launch_args(3, const_cast<char**>(argv));
        CHECK(daisy_emu::g_state.board_version.load() == static_cast<int>(BV::DAISY_SEED_3),
              "a trailing --board-version with no value changes nothing and does not read past argv");
    }
    {
        daisy_emu::g_state.board_version.store(static_cast<int>(BV::DAISY_SEED_1_1));
        const char* argv[] = {"effect_emu", "--tcp", "--board-version", "DAISY_SEED_2_DFM"};
        daisy_emu::apply_launch_args(4, const_cast<char**>(argv));
        daisy::DaisySeed hw;
        CHECK(hw.CheckBoardVersion() == BV::DAISY_SEED_2_DFM, "parsed after --tcp too (Windows transport)");
    }

    std::printf("\nResult: %s\n", failures == 0 ? "all passed" : "FAILURES");
    return failures == 0 ? 0 : 1;
}
