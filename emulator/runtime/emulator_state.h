#pragma once
#include <array>
#include <atomic>
#include <cassert>
#include <condition_variable>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <deque>
#include <functional>
#include <memory>
#include <mutex>
#include <string>
#include "daisy/audio_handle.h"
#include "daisy/midi_parser.h"
#include "scope_capture.h"
#include "session_recorder.h"
#include "session_player.h"
#include "wav_reader.h"

namespace daisy_emu {

// Clock mode: simulated = v1 sleep-paced loop; realtime = CoreAudio OS callback.
enum class AudioMode { Simulated = 0, Realtime = 1 };

// Lock-free single-producer / single-consumer ring buffer for IPC messages
// emitted from the CoreAudio real-time thread (AC-39).
//
// Producer (RT thread): push() — no mutex, no heap allocation after construction.
// Consumer (drain thread): pop() — no mutex on the producer path.
// Slot strings are pre-reserved to MAX_MSG bytes so assign() inside push()
// never triggers heap reallocation for typical scope/spectrum messages.
struct SpscIpcQueue {
    static constexpr size_t CAPACITY = 64;
    // 80 kB: accommodates the maximum scope message (~76 kB at SCOPE_BLOCKS=33,
    // SCOPE_STEP=4, rt_buffer_size=256). Must be ≥ that size to prevent
    // std::string::assign from reallocating on the RT thread.
    static constexpr size_t MAX_MSG  = 81920;

    struct alignas(64) Slot { std::string msg; };

    // Counts messages that arrived at push() already larger than MAX_MSG and
    // had to be truncated (FR-EMU-2) — a regression backstop for any future
    // producer (scope/spectrum or otherwise) that miscalculates its budget.
    // Public, like ipc_queue_drops on EmulatorState, so the drain thread can
    // fold it into the existing periodic drop report.
    std::atomic<uint32_t> oversize_drops{0};

    SpscIpcQueue() {
        for (auto& s : slots_) s.msg.reserve(MAX_MSG);
    }

    // Called from RT thread. Returns false if queue is full (message is dropped).
    // A message larger than MAX_MSG is truncated rather than assigned in full
    // (FR-EMU-2): slots_ are pre-reserved to exactly MAX_MSG bytes, so an
    // over-budget assign() would force a heap reallocation on this RT thread.
    bool push(const std::string& m) {
        ProducerGuard guard(producers_in_push_);
        size_t w    = write_.load(std::memory_order_relaxed);
        size_t next = (w + 1) % CAPACITY;
        if (next == read_.load(std::memory_order_acquire)) return false;
        if (m.size() > MAX_MSG) {
            slots_[w].msg.assign(m, 0, MAX_MSG);
            oversize_drops.fetch_add(1, std::memory_order_relaxed);
        } else {
            slots_[w].msg.assign(m);  // no alloc: capacity pre-reserved in constructor
        }
        assert(slots_[w].msg.size() <= MAX_MSG);
        write_.store(next, std::memory_order_release);
        return true;
    }

    // Overload for NUL-terminated C strings — avoids constructing a temporary
    // std::string on the RT thread when called with a string literal or char buf[].
    bool push(const char* m) {
        ProducerGuard guard(producers_in_push_);
        size_t w    = write_.load(std::memory_order_relaxed);
        size_t next = (w + 1) % CAPACITY;
        if (next == read_.load(std::memory_order_acquire)) return false;
        size_t len = std::strlen(m);
        if (len > MAX_MSG) {
            slots_[w].msg.assign(m, MAX_MSG);
            oversize_drops.fetch_add(1, std::memory_order_relaxed);
        } else {
            slots_[w].msg.assign(m);  // no alloc: capacity pre-reserved in constructor
        }
        assert(slots_[w].msg.size() <= MAX_MSG);
        write_.store(next, std::memory_order_release);
        return true;
    }

    // Called from drain thread. Returns false when queue is empty.
    bool pop(std::string& out) {
        size_t r = read_.load(std::memory_order_relaxed);
        if (r == write_.load(std::memory_order_acquire)) return false;
        out.assign(slots_[r].msg);
        read_.store((r + 1) % CAPACITY, std::memory_order_release);
        return true;
    }

private:
    // FR-EMU-13: debug builds assert this queue never has two producers
    // inside push() at once — the single-producer contract every caller
    // relies on. (Overlap, not thread identity, is checked: a queue may
    // legitimately get a new producer thread after an engine restart.)
    struct ProducerGuard {
#ifndef NDEBUG
        explicit ProducerGuard(std::atomic<int>& n) : n_(n) {
            const int before = n_.fetch_add(1, std::memory_order_acq_rel);
            assert(before == 0 && "SpscIpcQueue: two producers pushed concurrently");
            (void)before;
        }
        ~ProducerGuard() { n_.fetch_sub(1, std::memory_order_acq_rel); }
        std::atomic<int>& n_;
#else
        explicit ProducerGuard(std::atomic<int>&) {}
#endif
    };

    std::array<Slot, CAPACITY> slots_;
    std::atomic<size_t> write_{0};
    std::atomic<size_t> read_{0};
    std::atomic<int> producers_in_push_{0};
};

// FR-EMU-13: bounded multi-producer / single-consumer queue of short,
// fixed-size text messages (Vyukov-style per-slot sequence numbers). Any
// number of threads may push() concurrently — e.g. the effect's main loop and
// the audio callback both sending MIDI — without locking or allocating; the
// order in which producers claim slots defines one total order, so each
// thread's own messages stay in the order it sent them. A full queue rejects
// the push (the caller counts it) rather than overwriting anything.
template <size_t Capacity, size_t MaxMsg>
class MpscMsgQueue {
    static_assert((Capacity & (Capacity - 1)) == 0, "Capacity must be a power of two");
public:
    // Counts messages longer than MaxMsg - 1 that had to be truncated.
    std::atomic<uint32_t> oversize_drops{0};

    MpscMsgQueue() {
        for (size_t i = 0; i < Capacity; ++i) slots_[i].seq.store(i, std::memory_order_relaxed);
    }

    // Any thread. Returns false when the queue is full (message not queued).
    bool push(const char* m) {
        size_t pos = head_.load(std::memory_order_relaxed);
        Slot* slot = nullptr;
        for (;;) {
            slot = &slots_[pos & (Capacity - 1)];
            const size_t seq = slot->seq.load(std::memory_order_acquire);
            const auto diff = static_cast<std::ptrdiff_t>(seq) - static_cast<std::ptrdiff_t>(pos);
            if (diff == 0) {
                if (head_.compare_exchange_weak(pos, pos + 1, std::memory_order_relaxed)) break;
            } else if (diff < 0) {
                return false;  // full: the consumer has not freed this slot yet
            } else {
                pos = head_.load(std::memory_order_relaxed);
            }
        }
        size_t len = std::strlen(m);
        if (len > MaxMsg - 1) {
            len = MaxMsg - 1;
            oversize_drops.fetch_add(1, std::memory_order_relaxed);
        }
        std::memcpy(slot->msg, m, len);
        slot->len = static_cast<uint16_t>(len);
        slot->seq.store(pos + 1, std::memory_order_release);  // publish
        return true;
    }

    // Single consumer (the drain thread). Returns false when nothing is ready.
    bool pop(std::string& out) {
        Slot& slot = slots_[tail_ & (Capacity - 1)];
        if (slot.seq.load(std::memory_order_acquire) != tail_ + 1) return false;
        out.assign(slot.msg, slot.len);
        slot.seq.store(tail_ + Capacity, std::memory_order_release);  // free for the next lap
        ++tail_;
        return true;
    }

private:
    struct Slot {
        std::atomic<size_t> seq{0};
        uint16_t len{0};
        char     msg[MaxMsg];
    };
    std::array<Slot, Capacity> slots_;
    alignas(64) std::atomic<size_t> head_{0};  // next position to claim (producers)
    alignas(64) size_t tail_{0};               // next position to read (consumer only)
};

// Bounded, mutex-guarded FIFO of parsed MidiEvents (M47, FR-DEV-16/17) — the
// first *inbound* peripheral queue in this tree; every prior queue
// (ipc_queue, oled_queue) only ever carries data OUT of the emulator. Not on
// the RT audio path (the producer is the IPC-dispatch thread parsing an
// incoming `midiEvent` message; the consumer is the effect's own thread
// calling MidiUartHandler/MidiUsbHandler::PopEvent(), matching real
// libDaisy's call shape), so a plain mutex is fine here — the same
// non-RT convention recorder_mutex/player_mutex already use, unlike the
// lock-free SpscIpcQueue reserved for the RT-adjacent outbound path.
//
// A discrete note event must never be silently coalesced the way a
// continuous control's last-value state can be (two rapid NoteOn/NoteOff
// pairs are not the same as one), so this is a real FIFO, not an
// atomic-per-id slot like button_states/toggle_states. A full queue drops
// the *new* event (preserving the ordering of everything already queued)
// and counts it in drops, mirroring SpscIpcQueue's own "count, don't corrupt"
// contract.
struct MidiInQueue {
    static constexpr size_t CAPACITY = 256;

    bool push(const daisy::MidiEvent& ev) {
        std::lock_guard<std::mutex> lk(mutex_);
        if (queue_.size() >= CAPACITY) return false;
        queue_.push_back(ev);
        return true;
    }

    bool pop(daisy::MidiEvent& out) {
        std::lock_guard<std::mutex> lk(mutex_);
        if (queue_.empty()) return false;
        out = queue_.front();
        queue_.pop_front();
        return true;
    }

    bool empty() {
        std::lock_guard<std::mutex> lk(mutex_);
        return queue_.empty();
    }

private:
    std::mutex               mutex_;
    std::deque<daisy::MidiEvent> queue_;
};

// FR-DEV-51: the callbacks registered by MidiUartHandler/MidiUsbHandler::
// StartReceiveRt(). deliver_midi_input() (midi_input.cpp) hands every System
// Real-Time event to them, on the MIDI input thread that delivered it, instead
// of queueing it for PopEvent(). One slot per handler object (`owner`); a
// handler clears its slot when it is destroyed. Registration happens on the
// effect's thread and delivery on a MIDI input thread, hence the mutex. Never
// touched by the RT audio thread.
struct MidiRtCallbacks {
    using Callback = std::function<void(daisy::MidiEvent&)>;
    static constexpr size_t MAX_HANDLERS = 4;

    // An empty callback clears the slot (v9 queues real-time events then).
    // Returns false if every slot is taken by another handler.
    bool set(const void* owner, Callback fn) {
        std::lock_guard<std::mutex> lk(mutex_);
        for (auto& s : slots_) {
            if (s.owner == owner) {
                if (fn) s.fn = std::move(fn);
                else    s = Slot{};
                return true;
            }
        }
        if (!fn) return true;
        for (auto& s : slots_) {
            if (s.owner == nullptr) { s.owner = owner; s.fn = std::move(fn); return true; }
        }
        return false;
    }

    void clear(const void* owner) { set(owner, Callback{}); }

    // Calls every registered callback with `ev`; returns false if there are
    // none. The callbacks are copied out and called without the lock held, so
    // a callback may itself call StartReceiveRt() without deadlocking.
    bool dispatch(daisy::MidiEvent& ev) {
        std::array<Callback, MAX_HANDLERS> fns;
        size_t n = 0;
        {
            std::lock_guard<std::mutex> lk(mutex_);
            for (const auto& s : slots_)
                if (s.owner != nullptr) fns[n++] = s.fn;
        }
        for (size_t i = 0; i < n; ++i) fns[i](ev);
        return n > 0;
    }

private:
    struct Slot {
        const void* owner{nullptr};
        Callback    fn;
    };
    std::mutex                       mutex_;
    std::array<Slot, MAX_HANDLERS>   slots_{};
};

struct EmulatorState {
    // Audio configuration — set via IPC config message or shim calls.
    // FR-DEV-52: two rate domains. `sample_rate` is the *effect* rate (what
    // the effect's callback runs at: DaisySeed::SetAudioSampleRate() or the
    // `config` IPC message; generators, WAV, recording, scope and spectrum
    // use it). `device_sample_rate` is the host audio device's rate (the
    // `audioDevice` IPC message). Audio is resampled between the two.
    std::atomic<float>  sample_rate{48000.f};
    std::atomic<float>  device_sample_rate{48000.f};
    std::atomic<size_t> block_size{48};
    // FR-EMU-7: bumped whenever the `config` IPC handler updates sample_rate
    // or block_size, alongside notifying mode_cv. The active mode loop
    // (run_simulated/run_realtime in audio_engine.cpp) wakes on this even
    // when audio_mode itself hasn't changed, so it can return and let the
    // outer engine loop re-enter it with freshly re-read values — otherwise
    // a config update would only take effect after the next explicit mode
    // switch, and the values captured once at run_audio_engine() startup
    // would silently go stale for the rest of the session.
    std::atomic<uint64_t> config_generation{0};

    // FR-DEV-53: DaisySeed::BoardVersion as its v9 enum index, set once from
    // the `--board-version` launch argument (launch_args.h) before the
    // effect starts. Default 1 = DAISY_SEED_1_1.
    std::atomic<int> board_version{1};

    // Transport
    std::atomic<bool> transport_running{false};
    std::atomic<bool> shutdown{false};
    // FR-RTS-8: set when run_audio_engine() returns; the shutdown watcher
    // keeps waking the engine until it sees this (engine_notify.h).
    std::atomic<bool> engine_exited{false};
    // FR-EMU-11: set by main.cpp's shutdown_watcher only after audio_thread
    // has been joined — i.e. only once the drain thread has finished
    // flushing ipc_queue/oled_queue/midi_tx_queue/midi_rx_queue and LED state to
    // send_ipc. run_ipc_server()'s per-client read loop waits on this
    // (rather than tearing the connection down the instant `shutdown` flips)
    // so it can't race ahead of and close the socket / null out send_ipc
    // before that flush has actually reached the client.
    std::atomic<bool> telemetry_drained{false};

    // Sine generator
    std::atomic<float> sine_freq{440.f};
    std::atomic<float> sine_amp{0.353553f};  // ~-9 dBFS

    // FR-GEN-3 / FR-GEN-4: input generator. gen_kind is a GenKind value, or -1 for
    // "none" (the sine branch in simulated mode, the host input in real-time mode).
    // The IPC thread writes these; the audio thread reads them once per block and
    // owns the InputGenerator. gen_generation bumps when the stream must restart from
    // its initial state (generator newly selected, or applied from a stopped stream).
    std::atomic<int>      gen_kind{-1};
    std::atomic<uint64_t> gen_generation{0};
    std::atomic<float>    gen_freq{440.f};
    std::atomic<float>    gen_amp{0.25f};
    std::atomic<bool>     gen_pink{false};
    std::atomic<float>    gen_from{20.f};
    std::atomic<float>    gen_to{20000.f};
    std::atomic<float>    gen_time{5.f};
    std::atomic<float>    gen_period_ms{500.f};

    // ADC pot values (0..1), one per channel (Daisy Seed has 12 ADC channels)
    std::atomic<float> pot_values[12];

    // v2 (M10): virtual button state, indexed by canonical_gpio_index(pin) (AC-48).
    // Written by the IPC `button`/`buttonSnapshot` thread, read by the Switch
    // shim's Debounce(). The stored value is the *logical* press (active_level
    // is resolved UI-side), so Switch::Pressed() returns it directly.
    // kNumGpioPins = 64: port=0 occupies 0–30 (D/A pins), port=1 occupies 32–37 (A6–A11).
    static constexpr int kNumGpioPins = 64;

    // FR-DEV-56: I/O-expander pins continue the same numbering after the
    // board's slots — kNumGpioPins + slot * 8 + pin (expander_pin() below) — so
    // an expander input is a `btn<N>` id and an expander output a `led`
    // gpioPin, with no new message kind. One slot per I2C address a TCA9534
    // (0x20–0x27) or TCA9534A (0x38–0x3F) can have. src/devices/expander-pins.ts
    // mirrors this numbering.
    static constexpr int kNumExpanders   = 16;
    static constexpr int kExpanderPins   = 8;
    static constexpr int kNumDigitalPins = kNumGpioPins + kNumExpanders * kExpanderPins;
    std::atomic<bool> button_states[kNumDigitalPins];

    // The chip's registers, at their power-on values: every pin an input,
    // output register high. Written by the effect (any thread), read by the
    // effect and by LedSampler on the drain thread.
    struct ExpanderRegisters {
        std::atomic<uint8_t> output{0xFF};
        std::atomic<uint8_t> config{0xFF};  // 1 = input, 0 = output
    };
    ExpanderRegisters expanders[kNumExpanders];

    // v2 (M10) / FR-EMU-13: LED output is *state*, not an event stream. The
    // LED shim (SetLed / Led::Update) stores the latest level per pin here,
    // from any thread (effect loop or audio callback) with a plain atomic
    // store; the drain thread samples it (LedSampler, led_telemetry.h) and
    // sends a `led` message when a value differs from the last one sent.
    // -1 = never set. The onboard user LED maps to D23 =
    // canonical_gpio_index({0, 23}) = 23.
    static constexpr int kOnboardLedPin = 23;
    std::atomic<int8_t> led_state[kNumGpioPins];

    // FR-DEV-7: virtual toggle-switch (Switch3) position, indexed by
    // canonical_gpio_index(pin). Written by the IPC `controlValue`/
    // `controlSnapshot` handler (tgl<N> ids, N = the switch's pin A), read by
    // the Switch3 shim's Read(). Value is an integer position: 0, 1, or 2.
    std::atomic<int> toggle_states[kNumGpioPins];

    // FR-DEV-8 / FR-EMU-13: latest RGB LED colour, indexed by
    // canonical_gpio_index(r_pin). The three channels are packed into one
    // 64-bit word (pack_rgb in led_telemetry.h) so the drain thread never
    // sees a colour mixing channels from two different writes. 0 = never set.
    std::atomic<uint64_t> rgb_state[kNumGpioPins];

    // FR-DEV-9: encoder's accumulated position, indexed by
    // canonical_gpio_index(a_pin) — the primary (A-channel) pin. Written by
    // the IPC `controlValue` handler (enc<N> ids) as a value already wrapped
    // into [0, kEncoderPositionModulus); the Encoder shim's Debounce() derives
    // a per-callback delta by diffing against its own previously-read value
    // (mirrors button_states being read by Switch::Debounce()). The click
    // pin reuses button_states directly — no separate state needed for it.
    static constexpr int32_t kEncoderPositionModulus = 1024;
    std::atomic<int32_t> encoder_positions[kNumGpioPins];

    // v2: audio mode (simulated / realtime) and real-time audio configuration
    std::atomic<int>    audio_mode{0};           // AudioMode enum value
    std::atomic<size_t> rt_buffer_size{256};     // target buffer size for CoreAudio (FR-AU-9)
    std::atomic<uint32_t> xrun_count{0};         // incremented by CoreAudio on deadline miss
    // M15: master output volume (0.0–1.0) applied before CoreAudio write
    std::atomic<float>  output_volume{1.f};

    // v2 (M9): WAV file input. When wav_active is true, the simulated-clock loop
    // feeds wav_data into the input buffer instead of the sine generator.
    // wav_generation bumps on each (un)load so the engine can reset its playhead.
    //
    // wav_data_ptr / wav_data_in_use replace a wav_mutex + shared_ptr copy on
    // the RT thread (FR-RTS-3): the IPC thread publishes a new WavData via an
    // atomic pointer swap (retireWavData() in ipc_server.cpp — release-ordered,
    // no mutex); the audio engine loads it once per block (acquire) and
    // republishes the pointer it is currently reading via wav_data_in_use so
    // the IPC thread can confirm the engine has moved off the old WavData
    // before deleting it.
    std::atomic<bool>     wav_active{false};
    std::atomic<bool>     wav_loop{false};
    std::atomic<uint64_t> wav_generation{0};
    std::atomic<const WavData*> wav_data_ptr{nullptr};
    std::atomic<const WavData*> wav_data_in_use{nullptr};

    // v2 (M14): session recorder and player.
    // recorder is driven by the audio engine (enqueueBlock per block, RT-safe)
    // and the IPC thread (enqueuePot/enqueueButton, under recorder_mutex).
    // player is used by run_simulated as an input source when replay_active is
    // true; its RT-facing popBlock() (FR-RTS-3) needs no external locking —
    // player_mutex only guards the non-RT open()/close() lifecycle calls made
    // from the IPC and engine-management threads.
    std::mutex       recorder_mutex;
    SessionRecorder  recorder;
    std::mutex       player_mutex;
    SessionPlayer    player;
    std::atomic<bool> replay_active{false};
    // FR-RTS-7: set by the audio thread around its popBlock() call (see
    // replay_handoff.h); open()/close() wait for it to clear first.
    std::atomic<bool> replay_in_use{false};
    // FR-RTS-7: bumped on every replayStart, before replay_active is set.
    std::atomic<uint64_t> replay_generation{0};

    // Audio mode change notification — audio engine waits on this when in realtime mode.
    std::mutex              mode_mutex;
    std::condition_variable mode_cv;

    // Audio callbacks — exactly one is set by shim StartAudio(), read by audio engine.
    // Interleaved form (v1.0): InterleavingAudioCallback — flat L/R array.
    // Block/non-interleaved form (v1.1): AudioCallback — per-channel pointer array.
    // atomic (FR-QA-EMU-3): each StartAudio() overload nulls the other pointer,
    // and the audio engine re-reads both per block so a StartAudio() call made
    // after the engine has already started is picked up on the next block
    // instead of being latched to whichever overload ran first.
    std::atomic<daisy::AudioHandle::InterleavingAudioCallback> interleaving_cb{nullptr};
    std::atomic<daisy::AudioHandle::AudioCallback>             block_cb{nullptr};
    std::mutex              callback_mutex;
    std::condition_variable callback_cv;
    bool                    callback_set{false};

    // IPC output — set by ipc_server when a client is connected; nullptr otherwise.
    // Audio engine calls this to emit scope/status/event JSON lines.
    std::mutex                        send_mutex;
    std::function<void(std::string)>  send_ipc;
    // FR-DEV-56: bumped once a new client has received its handshake. The drain
    // thread then starts a fresh LedSampler, so LEDs and expander outputs set
    // before the client connected are reported to it too.
    std::atomic<uint32_t> client_generation{0};

    // FR-SCI-14b: `scopeCapture` arm/cancel requests, posted by dispatch() and
    // consumed by the non-RT drain thread that owns the ScopeCapture ring.
    ScopeCaptureMailbox scope_capture_mailbox;

    // Lock-free queue for IPC messages posted from the RT audio thread (AC-39).
    // The drain thread in run_audio_engine() reads this and forwards via send_ipc.
    SpscIpcQueue ipc_queue;
    // Counts messages silently dropped when ipc_queue is full (FR-QA-1).
    std::atomic<uint32_t> ipc_queue_drops{0};

    // FR-EMU-13: LED/RGB-LED telemetry no longer goes through a queue — see
    // led_state / rgb_state above and LedSampler (led_telemetry.h).

    // FR-DEV-14: a second, dedicated queue for OLED framebuffer frames — same
    // lock-free, non-allocating type as ipc_queue, but a separate instance.
    // OledDisplay::Update() is called from the effect's own while(1) loop
    // (effect_main()'s thread, see runtime/main.cpp), not the audio engine's
    // RT callback thread that owns ipc_queue; sharing that single instance
    // would turn it into a two-producer queue and break its SPSC invariant.
    // Drained alongside ipc_queue by the same drain thread in
    // run_audio_engine() — one consumer thread servicing two independent
    // SPSC queues is safe, since each queue's own single-producer/
    // single-consumer contract is unaffected by what else that thread does.
    SpscIpcQueue oled_queue;
    // Counts messages silently dropped when oled_queue is full.
    std::atomic<uint32_t> oled_queue_drops{0};

    // M47 (FR-DEV-16/17): inbound MIDI events, parsed from the `midiEvent`
    // IPC message by the IPC-dispatch thread and drained by whichever MIDI
    // handler (MidiUartHandler/MidiUsbHandler) the effect calls PopEvent()
    // on. Shared by both transports — only one MIDI peripheral is
    // realistically enabled at a time in a given effect, and the virtual
    // keyboard/host bridge (FR-DEV-18) is one logical input regardless of
    // which transport is declared.
    MidiInQueue midi_in_queue;
    // Counts inbound MIDI events dropped because midi_in_queue was full.
    std::atomic<uint32_t> midi_in_drops{0};

    // FR-DEV-50/51: the MIDI input path (midi_input.cpp). Every inbound byte
    // goes through one v9 MidiParser; midi_input_mutex serializes the MIDI
    // input threads (IPC dispatch, and the clock generator) so the parser and
    // midi_rx_queue each keep a single producer at a time.
    std::mutex         midi_input_mutex;
    daisy::MidiParser  midi_in_parser;
    MidiRtCallbacks    midi_rt_callbacks;

    // FR-EMU-13: outbound `midiTx` telemetry from MidiUartHandler::SendMessage
    // / MidiUsbHandler::SendMessage. MIDI is an event stream and effects send
    // it from both the main loop and the audio callback (e.g. MIDI clock), so
    // this is a multi-producer queue: every message is delivered in order, or
    // counted in midi_tx_queue_drops when the queue is full.
    MpscMsgQueue<1024, 128> midi_tx_queue;
    // Counts messages silently dropped when midi_tx_queue is full.
    std::atomic<uint32_t> midi_tx_queue_drops{0};

    // FR-EMU-9: outbound `midiRx` telemetry (own SpscIpcQueue instance,
    // separate from midi_tx_queue above) — emitted the moment the IPC thread
    // parses an inbound `midiEvent` message, regardless of whether the
    // effect has called PopEvent() yet, so the message monitor (FR-DEV-18)
    // shows real-time traffic rather than only what's been drained. Split
    // from a single shared midi_queue: the IPC thread (this queue's
    // producer) and the effect thread (midi_tx_queue's producer) are
    // different threads, so sharing one queue between them was a genuine
    // two-producer race.
    SpscIpcQueue midi_rx_queue;
    // Counts messages silently dropped when midi_rx_queue is full.
    std::atomic<uint32_t> midi_rx_queue_drops{0};

    EmulatorState() {
        for (auto& v : pot_values) v.store(0.f);
        for (auto& b : button_states) b.store(false);
        for (auto& l : led_state) l.store(-1);
        for (auto& t : toggle_states) t.store(0);
        for (auto& v : rgb_state) v.store(0);
        for (auto& p : encoder_positions) p.store(0);
    }
};

// Single global instance — defined in runtime/main.cpp.
extern EmulatorState g_state;

// FR-DEV-56: the expander slot of a 7-bit I2C address, or -1 when no TCA9534
// or TCA9534A can have it.
inline int expander_slot(uint8_t address) {
    if (address >= 0x20 && address <= 0x27) return address - 0x20;
    if (address >= 0x38 && address <= 0x3F) return address - 0x38 + 8;
    return -1;
}

// The digital pin number of an expander pin (button_states index, `led` gpioPin).
inline int expander_pin(int slot, int pin) {
    return EmulatorState::kNumGpioPins + slot * EmulatorState::kExpanderPins + pin;
}

}  // namespace daisy_emu
