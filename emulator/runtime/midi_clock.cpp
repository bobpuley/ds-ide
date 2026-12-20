#include "midi_clock.h"

#include <algorithm>
#include <cmath>

#include "midi_input.h"

namespace daisy_emu {

double MidiClock::clamp_bpm(double bpm) {
    if (!std::isfinite(bpm)) return kDefaultBpm;
    return std::min(kMaxBpm, std::max(kMinBpm, bpm));
}

double MidiClock::period_seconds(double bpm) {
    return 60.0 / (clamp_bpm(bpm) * kPpqn);
}

MidiClock::MidiClock(Sink sink) : sink_(std::move(sink)) {
    set_period_locked(kDefaultBpm);
}

MidiClock::~MidiClock() { shutdown(); }

void MidiClock::set_period_locked(double bpm) {
    period_ = std::chrono::duration_cast<SteadyClock::duration>(
        std::chrono::duration<double>(period_seconds(bpm)));
}

void MidiClock::command(Action action, double bpm) {
    {
        std::lock_guard<std::mutex> lk(mutex_);
        if (quit_) return;
        if (!thread_.joinable()) thread_ = std::thread([this] { run(); });

        set_period_locked(bpm);
        const auto now = SteadyClock::now();
        switch (action) {
            case Action::Start:
            case Action::Continue:
                // The transport byte goes out first, then the first clock at once.
                pending_.push_back(action == Action::Start ? kStart : kContinue);
                running_ = true;
                next_    = now;
                break;
            case Action::Stop:
                if (running_) pending_.push_back(kStop);
                running_ = false;
                break;
            case Action::Tempo:
                // Keep the phase: the next clock is one new period after the last one.
                if (running_) next_ = std::max(now, last_tick_ + period_);
                break;
        }
    }
    cv_.notify_all();
}

void MidiClock::shutdown() {
    {
        std::lock_guard<std::mutex> lk(mutex_);
        quit_    = true;
        running_ = false;
        pending_.clear();
    }
    cv_.notify_all();
    if (thread_.joinable() && thread_.get_id() != std::this_thread::get_id()) thread_.join();
}

void MidiClock::run() {
    std::unique_lock<std::mutex> lk(mutex_);
    while (!quit_) {
        if (!pending_.empty()) {
            const uint8_t b = pending_.front();
            pending_.pop_front();
            lk.unlock();
            sink_(b);
            lk.lock();
            continue;
        }
        if (!running_) {
            cv_.wait(lk, [this] { return quit_ || running_ || !pending_.empty(); });
            continue;
        }
        const auto now = SteadyClock::now();
        if (now < next_) {
            // Woken early by a command or spuriously: re-check everything.
            cv_.wait_until(lk, next_);
            continue;
        }
        last_tick_ = next_;
        next_ += period_;
        // A late wake-up is normal on a loaded host: the missed clocks go out
        // back to back on the next iterations, so the average rate stays
        // exact. Only a real suspension (over kMaxCatchUp behind) resyncs,
        // so a sleep/resume doesn't send a long burst.
        if (now - next_ > kMaxCatchUp) next_ = now + period_;
        lk.unlock();
        sink_(kTimingClock);
        lk.lock();
    }
}

MidiClock& midi_clock() {
    static MidiClock clock([](uint8_t b) { deliver_midi_input(b, 0, 0); });
    return clock;
}

}  // namespace daisy_emu
