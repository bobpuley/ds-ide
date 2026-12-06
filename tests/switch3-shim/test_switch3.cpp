// Unit test for the Switch3 (toggle switch) shim (M44, FR-DEV-7; FR-DEV-47).
//
// Exercises position read/round-trip logic against the virtual toggle-state
// array in EmulatorState, with no IPC or audio thread. Plain asserts; exit 0
// on success. Provides its own g_state definition (normally in main.cpp).
//
// FR-DEV-47: the shim has libDaisy's API — Init(pina, pinb), Read() sampling
// the position, POS_* constants, and no Debounce().

#include "daisy/switch3.h"
#include "emulator_state.h"

#include <cstdio>
#include <type_traits>
#include <utility>

// libDaisy's Switch3 has no Debounce(); code calling it must not compile.
template <typename T, typename = void>
struct has_debounce : std::false_type {};
template <typename T>
struct has_debounce<T, std::void_t<decltype(std::declval<T&>().Debounce())>> : std::true_type {};
static_assert(!has_debounce<daisy::Switch3>::value, "Switch3 must not have Debounce() (libDaisy has none)");

// Init takes both outer terminals, like libDaisy's Init(Pin pina, Pin pinb).
static_assert(std::is_same<decltype(std::declval<daisy::Switch3&>().Init(
                  std::declval<dsy_gpio_pin>(), std::declval<dsy_gpio_pin>())), void>::value,
              "Switch3::Init(pina, pinb)");

static_assert(daisy::Switch3::POS_CENTER == 0, "POS_CENTER");
static_assert(daisy::Switch3::POS_UP == 1 && daisy::Switch3::POS_LEFT == 1, "POS_UP / POS_LEFT");
static_assert(daisy::Switch3::POS_DOWN == 2 && daisy::Switch3::POS_RIGHT == 2, "POS_DOWN / POS_RIGHT");

namespace daisy_emu {
EmulatorState g_state;  // single global, as defined in runtime/main.cpp
}

static int failures = 0;
#define CHECK(cond, msg) do { \
    if (!(cond)) { std::printf("  FAIL  %s\n", msg); ++failures; } \
    else         { std::printf("  PASS  %s\n", msg); } \
} while (0)

static dsy_gpio_pin pin(uint8_t n) { return dsy_gpio_pin{0, n}; }

static void reset_state() {
    for (auto& t : daisy_emu::g_state.toggle_states) t.store(0);
}

static void test_default_position_is_zero() {
    reset_state();
    daisy::Switch3 sw;
    sw.Init(pin(5), pin(6));
    CHECK(sw.Read() == daisy::Switch3::POS_CENTER, "default position reads POS_CENTER");
}

static void test_position_round_trip() {
    reset_state();
    daisy::Switch3 sw;
    sw.Init(pin(5), pin(6));

    daisy_emu::g_state.toggle_states[5].store(1);
    CHECK(sw.Read() == 1, "position 1 round-trips");

    daisy_emu::g_state.toggle_states[5].store(2);
    CHECK(sw.Read() == 2, "position 2 round-trips");

    daisy_emu::g_state.toggle_states[5].store(0);
    CHECK(sw.Read() == 0, "position back to 0 round-trips");
}

static void test_two_switches_independent() {
    reset_state();
    daisy::Switch3 a, b;
    a.Init(pin(5), pin(6));
    b.Init(pin(7), pin(8));

    daisy_emu::g_state.toggle_states[5].store(2);
    CHECK(a.Read() == 2, "switch A on pins 5/6 reads 2");
    CHECK(b.Read() == 0, "switch B on pins 7/8 unaffected");
}

static void test_uninitialized_is_safe() {
    reset_state();
    daisy::Switch3 sw;  // never Init'd (pin_ = -1)
    CHECK(sw.Read() == 0, "uninitialized switch reads 0, no crash");
}

// Read() samples the virtual position on every call — no Debounce() step.
static void test_read_samples_live_state() {
    reset_state();
    daisy::Switch3 sw;
    sw.Init(pin(5), pin(6));
    daisy_emu::g_state.toggle_states[5].store(daisy::Switch3::POS_DOWN);
    CHECK(sw.Read() == daisy::Switch3::POS_DOWN, "Read() sees a new position without Debounce()");
    daisy_emu::g_state.toggle_states[5].store(daisy::Switch3::POS_UP);
    CHECK(sw.Read() == daisy::Switch3::POS_UP, "Read() follows the next change");
}

// The second pin is not a separate control: only pin A keys the IPC state.
static void test_pin_b_does_not_drive_position() {
    reset_state();
    daisy::Switch3 sw;
    sw.Init(pin(5), pin(6));
    daisy_emu::g_state.toggle_states[6].store(2);
    CHECK(sw.Read() == 0, "state on pin B is ignored");
}

// Out-of-range state (never sent by the extension) reads as centre.
static void test_out_of_range_state_is_center() {
    reset_state();
    daisy::Switch3 sw;
    sw.Init(pin(5), pin(6));
    daisy_emu::g_state.toggle_states[5].store(7);
    CHECK(sw.Read() == daisy::Switch3::POS_CENTER, "position 7 reads POS_CENTER");
    daisy_emu::g_state.toggle_states[5].store(-1);
    CHECK(sw.Read() == daisy::Switch3::POS_CENTER, "position -1 reads POS_CENTER");
}

int main() {
    std::printf("=== Switch3 shim unit tests (M44, FR-DEV-7, FR-DEV-47) ===\n");
    test_default_position_is_zero();
    test_position_round_trip();
    test_two_switches_independent();
    test_uninitialized_is_safe();
    test_read_samples_live_state();
    test_pin_b_does_not_drive_position();
    test_out_of_range_state_is_center();
    std::printf("\nResult: %s\n", failures == 0 ? "all passed" : "FAILURES");
    return failures == 0 ? 0 : 1;
}
