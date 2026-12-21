// FR-DEV-55: DigitalControl, v9's debouncer for non-GPIO inputs. The
// expected results are worked out from v9's hid/digital_control.h logic: an
// 8-bit shift register of samples; RisingEdge at 0x7f (seven 1s after a 0),
// Pressed at 0xff, FallingEdge at 0x80 (a 1 followed by seven 0s); Init(true)
// inverts the input. TimeHeldMs() counts from the rising edge via
// System::GetNow().

#include "hid/digital_control.h"
#include "daisy_seed.h"  // v9's daisy.h also brings it in
#include "emulator_state.h"

#include <cstdio>
#include <type_traits>

namespace daisy_emu { EmulatorState g_state; }

using daisy::DigitalControl;
using daisy::System;

static int failures = 0;
#define CHECK(cond, msg) do { \
    if (!(cond)) { std::printf("  FAIL  %s\n", msg); ++failures; } \
    else         { std::printf("  PASS  %s\n", msg); } \
} while (0)

struct Flags { bool rise, fall, pressed; };
static Flags flags(const DigitalControl& d) { return {d.RisingEdge(), d.FallingEdge(), d.Pressed()}; }

int main() {
    std::printf("=== DigitalControl unit tests (M105 / FR-DEV-55) ===\n\n");

    static_assert(std::is_same<decltype(DigitalControl{}.state_), uint8_t>::value, "state_ is a uint8_t, as v9");
    static_assert(std::is_same<decltype(DigitalControl{}.flip_), bool>::value, "flip_ is a bool, as v9");
    static_assert(std::is_same<decltype(DigitalControl{}.rising_edge_time_), uint32_t>::value,
                  "rising_edge_time_ is a uint32_t, as v9");
    static_assert(std::is_same<decltype(DigitalControl{}.TimeHeldMs()), uint32_t>::value, "TimeHeldMs() returns uint32_t");
    static_assert(std::is_same<decltype(System::GetNow()), uint32_t>::value, "System::GetNow() returns uint32_t");

    // --- press: seven high samples give the rising edge, the eighth Pressed ---
    {
        DigitalControl d;
        d.Init(false);
        CHECK(d.state_ == 0x00 && !d.flip_, "Init(false) clears the state");
        bool early_edge = false;
        for (int i = 0; i < 6; ++i) { d.Debounce(true); early_edge |= d.RisingEdge() || d.Pressed(); }
        CHECK(!early_edge, "no edge and not pressed during the first six high samples");
        d.Debounce(true);
        Flags f = flags(d);
        CHECK(d.state_ == 0x7f && f.rise && !f.pressed && !f.fall, "the seventh high sample is the rising edge (0x7f)");
        d.Debounce(true);
        f = flags(d);
        CHECK(d.state_ == 0xff && f.pressed && !f.rise, "the eighth high sample is Pressed (0xff), edge gone");
        d.Debounce(true);
        CHECK(d.Pressed() && !d.RisingEdge(), "stays pressed while held");

        // --- release: seven low samples after the last high one give the falling edge ---
        bool early_fall = false;
        for (int i = 0; i < 6; ++i) { d.Debounce(false); early_fall |= d.FallingEdge(); }
        CHECK(!early_fall && !d.Pressed(), "the first low sample ends Pressed, no falling edge yet");
        d.Debounce(false);
        f = flags(d);
        CHECK(d.state_ == 0x80 && f.fall && !f.pressed, "the seventh low sample is the falling edge (0x80)");
        d.Debounce(false);
        CHECK(d.state_ == 0x00 && !d.FallingEdge(), "the falling edge lasts one sample");
    }

    // --- bounce: a glitch resets the count, as v9 ---
    {
        DigitalControl d;
        d.Init(false);
        // low glitch at index 3; seven highs after it end at index 10
        const bool seq[] = {true, true, true, false, true, true, true, true, true, true, true};
        int rise_at = -1;
        for (int i = 0; i < 11; ++i) {
            d.Debounce(seq[i]);
            if (d.RisingEdge() && rise_at < 0) rise_at = i;
        }
        CHECK(rise_at == 10, "a low glitch restarts the debounce: the edge comes seven highs after it");
    }

    // --- flip: Init(true) inverts the input (active-low) ---
    {
        DigitalControl d;
        d.Init(true);
        for (int i = 0; i < 7; ++i) d.Debounce(false);
        CHECK(d.RisingEdge(), "with flip, seven low samples are the rising edge");
        d.Debounce(false);
        CHECK(d.Pressed(), "with flip, low input reads as pressed");
        for (int i = 0; i < 7; ++i) d.Debounce(true);
        CHECK(d.FallingEdge(), "with flip, seven high samples are the falling edge");
    }

    // --- timing ---
    {
        const uint32_t t0 = System::GetNow();
        System::Delay(30);
        const uint32_t t1 = System::GetNow();
        CHECK(t1 - t0 >= 30 && t1 - t0 < 1000, "System::GetNow() counts milliseconds");

        DigitalControl d;
        d.Init(false);
        CHECK(d.TimeHeldMs() == 0, "TimeHeldMs() is 0 when not pressed");
        for (int i = 0; i < 8; ++i) d.Debounce(true);
        System::Delay(40);
        const uint32_t held = d.TimeHeldMs();
        CHECK(held >= 40 && held < 1000, "TimeHeldMs() counts from the rising edge while pressed");
        d.Debounce(false);
        CHECK(d.TimeHeldMs() == 0, "TimeHeldMs() is 0 again once released");
    }

    std::printf("\nResult: %s\n", failures == 0 ? "all passed" : "FAILURES");
    return failures == 0 ? 0 : 1;
}
