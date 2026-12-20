#pragma once
#include <chrono>
#include <condition_variable>
#include <cstdint>
#include <deque>
#include <functional>
#include <mutex>
#include <thread>

// Emulator-side MIDI clock source (M103, FR-MIDI-2). The MIDI panel sends a
// `midiClock {bpm, action, target}` IPC message; this class turns it into
// MIDI bytes on its own thread: Start (FA), Continue (FB) or Stop (FC), and
// Timing Clock (F8) at 24 PPQN while running. Every byte goes to the sink,
// which in the emulator is the shared MIDI input path (deliver_midi_input),
// so the clock reaches the effect exactly like host-bridge bytes.
//
// Timing: each clock is due at an absolute deadline (`next += period`, the
// same drift-free pattern as System::Delay), so scheduling jitter never adds
// up: clocks missed by a late wake-up are sent at once. Only when the thread
// is more than kMaxCatchUp behind (e.g. the host was suspended) does it
// resynchronise instead of sending a long burst.
//
// Not used by the RT audio thread. The sink is called on the clock thread
// without the clock's mutex held.
namespace daisy_emu {

class MidiClock {
public:
    using Sink = std::function<void(uint8_t)>;
    enum class Action { Start, Stop, Continue, Tempo };

    static constexpr double  kMinBpm      = 20.0;
    static constexpr double  kMaxBpm      = 300.0;
    static constexpr double  kDefaultBpm  = 120.0;
    static constexpr int     kPpqn        = 24;
    static constexpr uint8_t kTimingClock = 0xF8;
    static constexpr uint8_t kStart       = 0xFA;
    static constexpr uint8_t kContinue    = 0xFB;
    static constexpr uint8_t kStop        = 0xFC;

    static double clamp_bpm(double bpm);
    static double period_seconds(double bpm);

    explicit MidiClock(Sink sink);
    ~MidiClock();
    MidiClock(const MidiClock&)            = delete;
    MidiClock& operator=(const MidiClock&) = delete;

    /** Applies a panel command. The thread starts on the first command. */
    void command(Action action, double bpm);

    /** Stops the thread (no further bytes). Safe to call more than once. */
    void shutdown();

private:
    using SteadyClock = std::chrono::steady_clock;
    static constexpr std::chrono::seconds kMaxCatchUp{1};

    void run();
    void set_period_locked(double bpm);

    Sink                     sink_;
    std::mutex               mutex_;
    std::condition_variable  cv_;
    std::thread              thread_;
    std::deque<uint8_t>      pending_;  // transport bytes to send before the next clock
    bool                     running_{false};
    bool                     quit_{false};
    SteadyClock::duration    period_{};
    SteadyClock::time_point  next_{};
    SteadyClock::time_point  last_tick_{};
};

/** The emulator's one clock, wired to deliver_midi_input(). */
MidiClock& midi_clock();

}  // namespace daisy_emu
