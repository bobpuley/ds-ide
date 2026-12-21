// Unit test for the emulator-side MIDI clock (M103, FR-MIDI-2).
//
// Drives daisy_emu::MidiClock with a recording sink and checks the bytes it
// sends (Start/Continue/Stop, then Timing Clock at 24 PPQN) and their timing:
// the mean clock period over 10 s at 120 BPM stays within ±1 % of the target
// (drift-free deadline). Also checks, through the real MIDI input path, that a
// StartReceiveRt callback receives the clock on the clock's thread.
// Plain asserts; exit 0 on success.

#include "midi_clock.h"
#include "midi_input.h"
#include "emulator_state.h"
#include "daisy/midi_uart_handler.h"

#include <chrono>
#include <cmath>
#include <cstdio>
#include <mutex>
#include <thread>
#include <vector>

namespace daisy_emu {
EmulatorState g_state;  // single global, as defined in runtime/main.cpp
}

static int failures = 0;
#define CHECK(cond, msg) do { \
    if (!(cond)) { std::printf("  FAIL  %s\n", msg); ++failures; } \
    else         { std::printf("  PASS  %s\n", msg); } \
} while (0)

using Clock = std::chrono::steady_clock;

struct Recorder {
    struct Byte { uint8_t b; Clock::time_point t; };
    std::mutex        m;
    std::vector<Byte> bytes;

    daisy_emu::MidiClock::Sink sink() {
        return [this](uint8_t b) {
            std::lock_guard<std::mutex> lk(m);
            bytes.push_back({b, Clock::now()});
        };
    }
    std::vector<Byte> snapshot() {
        std::lock_guard<std::mutex> lk(m);
        return bytes;
    }
    size_t count(uint8_t b) {
        size_t n = 0;
        for (const auto& x : snapshot()) n += x.b == b;
        return n;
    }
};

static void sleep_ms(int ms) { std::this_thread::sleep_for(std::chrono::milliseconds(ms)); }

// Clocks expected between two instants at `bpm` — the tests compare against
// the time that really passed, so a test thread that oversleeps on a loaded
// CI runner does not make the check fail.
static double expected_clocks(Clock::time_point from, Clock::time_point to, double bpm) {
    return std::chrono::duration<double>(to - from).count() / daisy_emu::MidiClock::period_seconds(bpm);
}

static void test_period_for_bpm() {
    using daisy_emu::MidiClock;
    CHECK(std::abs(MidiClock::period_seconds(120.0) - 0.5 / 24.0) < 1e-12, "120 BPM: one clock every 1/48 s (24 PPQN)");
    CHECK(MidiClock::clamp_bpm(5.0) == MidiClock::kMinBpm && MidiClock::clamp_bpm(999.0) == MidiClock::kMaxBpm,
          "BPM is clamped to the supported range");
    CHECK(MidiClock::clamp_bpm(std::nan("")) == MidiClock::kDefaultBpm, "a NaN BPM falls back to the default");
}

static void test_start_sends_start_then_clocks() {
    Recorder rec;
    daisy_emu::MidiClock clock(rec.sink());
    clock.command(daisy_emu::MidiClock::Action::Start, 300.0);
    sleep_ms(200);
    clock.shutdown();
    auto bytes = rec.snapshot();
    CHECK(!bytes.empty() && bytes[0].b == 0xFA, "Start sends FA first");
    CHECK(rec.count(0xF8) >= 20, "then Timing Clock bytes follow (300 BPM: ~24 in 200 ms)");
}

static void test_stop_sends_stop_and_halts_clocks() {
    Recorder rec;
    daisy_emu::MidiClock clock(rec.sink());
    clock.command(daisy_emu::MidiClock::Action::Start, 240.0);
    sleep_ms(100);
    clock.command(daisy_emu::MidiClock::Action::Stop, 240.0);
    sleep_ms(30);
    size_t clocks_at_stop = rec.count(0xF8);
    sleep_ms(150);
    clock.shutdown();
    auto bytes = rec.snapshot();
    CHECK(rec.count(0xFC) == 1, "Stop sends FC once");
    CHECK(rec.count(0xF8) == clocks_at_stop, "no Timing Clock after Stop");
    CHECK(!bytes.empty() && bytes.back().b == 0xFC, "FC is the last byte sent");
}

static void test_continue_sends_continue_then_clocks() {
    Recorder rec;
    daisy_emu::MidiClock clock(rec.sink());
    clock.command(daisy_emu::MidiClock::Action::Continue, 300.0);
    sleep_ms(120);
    clock.shutdown();
    auto bytes = rec.snapshot();
    CHECK(!bytes.empty() && bytes[0].b == 0xFB, "Continue sends FB first");
    CHECK(rec.count(0xF8) >= 10, "then Timing Clock bytes follow");
    CHECK(rec.count(0xFA) == 0, "Continue does not send Start");
}

static void test_tempo_while_stopped_sends_nothing() {
    Recorder rec;
    daisy_emu::MidiClock clock(rec.sink());
    clock.command(daisy_emu::MidiClock::Action::Tempo, 200.0);
    sleep_ms(80);
    clock.shutdown();
    CHECK(rec.snapshot().empty(), "a tempo change while stopped sends nothing");
}

// Mean period of the clock bytes in `bytes` after the first `skip`.
static double mean_period(const std::vector<Recorder::Byte>& bytes, size_t skip = 0) {
    std::vector<Clock::time_point> ticks;
    for (const auto& x : bytes) if (x.b == 0xF8) ticks.push_back(x.t);
    if (ticks.size() < skip + 2) return 0.0;
    std::chrono::duration<double> span = ticks.back() - ticks[skip];
    return span.count() / static_cast<double>(ticks.size() - 1 - skip);
}

static void test_tempo_change_retimes_a_running_clock() {
    Recorder rec;
    daisy_emu::MidiClock clock(rec.sink());
    clock.command(daisy_emu::MidiClock::Action::Start, 60.0);
    sleep_ms(300);
    const auto changed = Clock::now();
    clock.command(daisy_emu::MidiClock::Action::Tempo, 240.0);
    sleep_ms(500);
    clock.shutdown();
    std::vector<Recorder::Byte> after;
    for (const auto& x : rec.snapshot()) if (x.b == 0xF8 && x.t >= changed) after.push_back(x);
    const double mean   = mean_period(after, 1);
    const double target = daisy_emu::MidiClock::period_seconds(240.0);
    CHECK(mean > 0.0 && std::abs(mean / target - 1.0) <= 0.10, "a tempo change re-times a running clock at once");
    CHECK(rec.count(0xFA) == 1, "a tempo change sends no extra Start");
}

// DoD: the clock period stays within ±1 % of the target over 10 s at 120 BPM.
static void test_period_accuracy_over_ten_seconds() {
    Recorder rec;
    daisy_emu::MidiClock clock(rec.sink());
    const auto from = Clock::now();
    clock.command(daisy_emu::MidiClock::Action::Start, 120.0);
    sleep_ms(10000);
    clock.shutdown();
    const auto to = Clock::now();
    const double target = daisy_emu::MidiClock::period_seconds(120.0);
    const double mean   = mean_period(rec.snapshot());
    std::printf("        120 BPM: %zu clocks, mean period %.6f s (target %.6f s, %+.3f %%)\n",
                rec.count(0xF8), mean, target, (mean / target - 1.0) * 100.0);
    CHECK(std::abs(mean / target - 1.0) <= 0.01, "mean clock period within ±1 % of the target over 10 s");
    CHECK(std::abs(static_cast<double>(rec.count(0xF8)) - expected_clocks(from, to, 120.0)) <= 3.0,
          "the clock count matches the elapsed time (~480 in 10 s, nothing lost)");
}

// Through the real input path: the clock reaches a StartReceiveRt callback on
// the clock's own thread (not the effect's or the audio thread), and is not
// queued for PopEvent().
static void test_clock_reaches_start_receive_rt_on_the_clock_thread() {
    daisy::MidiUartHandler handler;
    handler.Init(daisy::MidiUartHandler::Config());
    std::mutex m;
    std::vector<std::thread::id> threads;
    size_t starts = 0;
    handler.StartReceiveRt([&](daisy::MidiEvent& ev) {
        std::lock_guard<std::mutex> lk(m);
        threads.push_back(std::this_thread::get_id());
        if (ev.srt_type == daisy::Start) ++starts;
    });

    daisy_emu::MidiClock clock([](uint8_t b) { daisy_emu::deliver_midi_input(b, 0, 0); });
    clock.command(daisy_emu::MidiClock::Action::Start, 300.0);
    sleep_ms(100);
    clock.shutdown();

    std::lock_guard<std::mutex> lk(m);
    bool off_main = !threads.empty();
    bool one_thread = !threads.empty();
    for (auto id : threads) {
        off_main   = off_main && id != std::this_thread::get_id();
        one_thread = one_thread && id == threads.front();
    }
    CHECK(starts == 1 && threads.size() > 5, "Start and clocks reach the StartReceiveRt callback");
    CHECK(off_main && one_thread, "the callback runs on the clock's thread, not the effect's");
    CHECK(!handler.HasEvents(), "real-time bytes from the clock are not queued with StartReceiveRt");
}

// A late wake-up (loaded host, slow consumer) must not lose clocks: the
// missed ones are sent at once, so the average rate stays exact. Found on a
// CI runner whose timer wake-ups came more than one period late.
static void test_late_wakeups_do_not_lose_clocks() {
    Recorder rec;
    int n = 0;
    auto record = rec.sink();
    daisy_emu::MidiClock clock([&](uint8_t b) {
        record(b);
        if (b == 0xF8 && ++n % 12 == 0) sleep_ms(70);  // stall > 3 periods at 120 BPM
    });
    const auto from = Clock::now();
    clock.command(daisy_emu::MidiClock::Action::Start, 120.0);
    sleep_ms(3000);
    // Take the end time before shutdown(): it joins the clock thread, which can
    // be in the middle of a 70 ms stall, and the clocks for that wait are never
    // sent (quit is already set), so counting it would charge up to 3.4 more
    // clocks to the clock.
    const auto to = Clock::now();
    clock.shutdown();
    const double clocks   = static_cast<double>(rec.count(0xF8));
    const double expected = expected_clocks(from, to, 120.0);
    std::printf("        120 BPM with 70 ms stalls: %.0f clocks, %.1f expected\n", clocks, expected);
    // A stall can leave up to 4 clocks still owed when the clock is shut down.
    CHECK(clocks >= expected - 5.0 && clocks <= expected + 1.0, "late wake-ups are caught up: no clocks lost");
}

int main() {
    std::printf("=== MIDI clock unit tests (M103, FR-MIDI-2) ===\n");
    test_period_for_bpm();
    test_start_sends_start_then_clocks();
    test_stop_sends_stop_and_halts_clocks();
    test_continue_sends_continue_then_clocks();
    test_tempo_while_stopped_sends_nothing();
    test_tempo_change_retimes_a_running_clock();
    test_clock_reaches_start_receive_rt_on_the_clock_thread();
    test_late_wakeups_do_not_lose_clocks();
    test_period_accuracy_over_ten_seconds();
    std::printf("\nResult: %s\n", failures == 0 ? "all passed" : "FAILURES");
    return failures == 0 ? 0 : 1;
}
