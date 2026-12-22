#include "audio_engine.h"
#include "block_adapter.h"
#include "audio_device.h"
#include "emulator_state.h"
#include "session_player.h"
#include "session_recorder.h"
#include "wav_reader.h"
#include "input_generators.h"
#include "led_telemetry.h"
#include "wav_handoff.h"
#include "replay_handoff.h"
#include "engine_notify.h"
#include <algorithm>
#include <cfloat>
#include <chrono>
#include <cmath>
#include <complex>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <memory>
#include <string>
#include <thread>
#include <vector>

#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif

namespace daisy_emu {

// ---- Helpers ----------------------------------------------------------------

// Post msg to the SPSC queue; drained to the IPC socket by the non-RT drain
// thread started in run_audio_engine() (AC-39). Safe to call from RT thread.
// The const char* overload avoids constructing a temporary std::string (FR-RTS-2).
// Drops are counted atomically; the drain thread reports them periodically (FR-QA-1).
static void ipc_send(const char* msg) {
    if (!g_state.ipc_queue.push(msg))
        g_state.ipc_queue_drops.fetch_add(1, std::memory_order_relaxed);
}
// FR-EMU-10: sends a message built on the non-RT drain thread straight to
// the IPC socket, bypassing ipc_queue (which that same thread already owns
// as a consumer — routing through it would just be a redundant hop). Mirrors
// the send_mutex-guarded forwarding drain_thread already does for every
// other popped queue (see run_audio_engine() below). Never called from the
// RT thread — unlike ipc_send() above, it acquires send_mutex directly.
static void drain_send(const std::string& msg) {
    std::lock_guard<std::mutex> lk(g_state.send_mutex);
    if (g_state.send_ipc) g_state.send_ipc(msg);
}

// ---- Inline radix-2 FFT (Cooley-Tukey, power-of-2 N) -----------------------

static void fft_radix2(std::vector<std::complex<float>>& x) {
    size_t N = x.size();
    // Bit-reversal permutation
    for (size_t i = 1, j = 0; i < N; ++i) {
        size_t bit = N >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) std::swap(x[i], x[j]);
    }
    // Butterfly stages
    for (size_t len = 2; len <= N; len <<= 1) {
        float angle = static_cast<float>(-2.0 * M_PI / static_cast<double>(len));
        std::complex<float> wlen(std::cos(angle), std::sin(angle));
        for (size_t i = 0; i < N; i += len) {
            std::complex<float> w(1.f, 0.f);
            for (size_t j = 0; j < len / 2; ++j) {
                std::complex<float> u = x[i + j];
                std::complex<float> v = x[i + j + len / 2] * w;
                x[i + j]           = u + v;
                x[i + j + len / 2] = u - v;
                w *= wlen;
            }
        }
    }
}

// Fills mag_out (N/2 entries) with the single-sided magnitude spectrum of samples.
// Uses work (size N) as scratch space. Both buffers must be pre-allocated (FR-RTS-2).
static void magnitude_spectrum(const std::vector<float>& samples,
                               std::vector<std::complex<float>>& work,
                               std::vector<float>& mag_out) {
    const size_t N = samples.size();
    const float inv_n1 = 1.f / static_cast<float>(N > 1 ? N - 1 : 1);
    for (size_t i = 0; i < N; ++i) {
        float w = 0.5f * (1.f - std::cos(2.f * static_cast<float>(M_PI) * static_cast<float>(i) * inv_n1));
        work[i] = std::complex<float>(samples[i] * w, 0.f);
    }
    fft_radix2(work);
    const float norm = 2.f / static_cast<float>(N);
    for (size_t i = 0; i < N / 2; ++i)
        mag_out[i] = std::abs(work[i]) * norm;
}

// Writes into a pre-allocated std::string to avoid RT heap allocation (FR-RTS-2).
static void build_spectrum_json(const std::vector<float>& in_mag,
                                const std::vector<float>& out_mag,
                                float bin_hz,
                                std::string& s) {
    char num[32];
    std::snprintf(num, sizeof(num), "%.4f", static_cast<double>(bin_hz));
    s.clear();
    s += "{\"type\":\"spectrum\",\"binHz\":";
    s += num;
    s += ",\"in_fft\":[";
    for (size_t i = 0; i < in_mag.size(); ++i) {
        if (i) s += ',';
        std::snprintf(num, sizeof(num), "%.6g", static_cast<double>(in_mag[i]));
        s += num;
    }
    s += "],\"out_fft\":[";
    for (size_t i = 0; i < out_mag.size(); ++i) {
        if (i) s += ',';
        std::snprintf(num, sizeof(num), "%.6g", static_cast<double>(out_mag[i]));
        s += num;
    }
    s += "]}";
}

// ---- FFT accumulation state -------------------------------------------------

struct FftState {
    static constexpr size_t N_FFT = 1024;

    std::vector<float> in_samples, out_samples;
    // Pre-allocated working buffers — no RT heap allocation in compute path (FR-RTS-2).
    std::vector<std::complex<float>> fft_work;    // size N_FFT
    std::vector<float>               mag_in_buf;  // size N_FFT/2
    std::vector<float>               mag_out_buf; // size N_FFT/2
    std::string                      json_buf;    // pre-reserved to MAX_MSG

    FftState() {
        in_samples.reserve(N_FFT);
        out_samples.reserve(N_FFT);
        fft_work.resize(N_FFT);
        mag_in_buf.resize(N_FFT / 2);
        mag_out_buf.resize(N_FFT / 2);
        json_buf.reserve(SpscIpcQueue::MAX_MSG);
    }

    void reset() { in_samples.clear(); out_samples.clear(); }

    // Accumulate left-channel samples from interleaved stereo buffers.
    // Returns true when N_FFT samples are ready.
    bool accumulate(const std::vector<float>& in_buf,
                    const std::vector<float>& out_buf,
                    size_t frames) {
        size_t space = N_FFT - in_samples.size();
        size_t take  = std::min(frames, space);
        for (size_t i = 0; i < take; ++i) {
            in_samples.push_back(in_buf[2 * i]);
            out_samples.push_back(out_buf[2 * i]);
        }
        return in_samples.size() >= N_FFT;
    }
};

// ---- Scope + Spectrum emit helper -------------------------------------------

// FR-EMU-10: called from the non-RT drain thread only (see ScopeBlockQueue
// above) — accumulation, FFT, and JSON building all happen off the audio
// callback's deadline.
static void emit_spectrum_if_ready(FftState& fft,
                                   const std::vector<float>& in_buf,
                                   const std::vector<float>& out_buf,
                                   size_t frames,
                                   float sample_rate) {
    if (!fft.accumulate(in_buf, out_buf, frames)) return;
    float bin_hz = sample_rate / static_cast<float>(FftState::N_FFT);
    magnitude_spectrum(fft.in_samples,  fft.fft_work, fft.mag_in_buf);
    magnitude_spectrum(fft.out_samples, fft.fft_work, fft.mag_out_buf);
    build_spectrum_json(fft.mag_in_buf, fft.mag_out_buf, bin_hz, fft.json_buf);
    drain_send(fft.json_buf);
    fft.reset();
}

// Writes into a pre-allocated std::string to avoid RT heap allocation (FR-RTS-2).
static void build_scope_json(const std::vector<float>& in_pts,
                             const std::vector<float>& out_pts,
                             const std::vector<float>& out_r_pts,
                             size_t step,
                             std::string& s) {
    char num[32];
    s.clear();
    s += "{\"type\":\"scope\",\"in\":[";
    for (size_t i = 0; i < in_pts.size(); ++i) {
        if (i) s += ',';
        std::snprintf(num, sizeof(num), "%.6g", in_pts[i]);
        s += num;
    }
    s += "],\"out\":[";
    for (size_t i = 0; i < out_pts.size(); ++i) {
        if (i) s += ',';
        std::snprintf(num, sizeof(num), "%.6g", out_pts[i]);
        s += num;
    }
    s += "],\"out_r\":[";
    for (size_t i = 0; i < out_r_pts.size(); ++i) {
        if (i) s += ',';
        std::snprintf(num, sizeof(num), "%.6g", out_r_pts[i]);
        s += num;
    }
    // FR-SCI-2: decimation factor, so the webview can derive the effective sample rate.
    std::snprintf(num, sizeof(num), "],\"step\":%zu}", step);
    s += num;
}

// FR-SCI-14b: one full-rate triggered window. Sent via drain_send() (not the SPSC
// queue), so it is not bound by MAX_MSG. Non-RT drain thread only.
static void build_scope_capture_json(const ScopeCapture::Window& w, float rate, std::string& s) {
    char num[32];
    auto append = [&](const std::vector<float>& v) {
        for (size_t i = 0; i < v.size(); ++i) {
            if (i) s += ',';
            std::snprintf(num, sizeof(num), "%.6g", v[i]);
            s += num;
        }
    };
    s.clear();
    s += "{\"type\":\"scope_capture\",\"in\":[";
    append(w.in);
    s += "],\"out\":[";
    append(w.out);
    s += "],\"out_r\":[";
    append(w.out_r);
    std::snprintf(num, sizeof(num), "],\"rate\":%.6g,\"trigger\":%zu}", rate, w.trigger);
    s += num;
}

// Scan output for NaN/Inf, denormals, and clipping (FR-RU-4). Sends at most
// one IPC event per kind per call. Returns immediately once all three have fired.
static void scan_output_and_notify(const std::vector<float>& out_buf, size_t n) {
    bool sent_nan = false, sent_clip = false, sent_denormal = false;
    for (size_t i = 0; i < n && !(sent_nan && sent_clip && sent_denormal); ++i) {
        float s = out_buf[i];
        int cls = std::fpclassify(s);
        if ((cls == FP_NAN || cls == FP_INFINITE) && !sent_nan) {
            ipc_send("{\"type\":\"event\",\"kind\":\"nan\"}");
            sent_nan = true;
        } else if (cls == FP_SUBNORMAL && !sent_denormal) {
            ipc_send("{\"type\":\"event\",\"kind\":\"denormal\"}");
            sent_denormal = true;
        } else if (cls == FP_NORMAL && std::fabs(s) > 1.f && !sent_clip) {
            ipc_send("{\"type\":\"event\",\"kind\":\"clip\"}");
            sent_clip = true;
        }
    }
}

// ---- Scope state (shared across modes, reset on mode switch) ----------------

struct ScopeState {
    static constexpr size_t SCOPE_BLOCKS = 33;

    // Reference hardware frame size SCOPE_STEP_BASE was originally tuned for
    // (rt_buffer_size default = 256 — see SpscIpcQueue::MAX_MSG's comment,
    // sized for the ~76 kB message this combination produces).
    static constexpr size_t SCOPE_STEP_BASE_FRAMES = 256;
    static constexpr size_t SCOPE_STEP_BASE        = 4;

    // FR-EMU-2: the per-channel sample budget is derived from
    // SpscIpcQueue::MAX_MSG instead of being sized independently, so
    // build_scope_json()'s output can never structurally exceed the SPSC
    // slot capacity regardless of hardware frame size. kBytesPerValueWorstCase
    // bounds the widest "%.6g" output plus its separating comma (e.g.
    // "-1.23046e-05,"); kFixedOverheadBytes covers the surrounding JSON
    // skeleton (keys, brackets, braces).
    static constexpr size_t kBytesPerValueWorstCase = 16;
    static constexpr size_t kFixedOverheadBytes     = 128;
    static constexpr size_t SCOPE_SAMPLES_MAX =
        (SpscIpcQueue::MAX_MSG - kFixedOverheadBytes) / (3 * kBytesPerValueWorstCase);

    std::vector<float> in, out, out_r;
    size_t step_used{SCOPE_STEP_BASE};  // decimation of the last accumulate(); reported as "step" (FR-SCI-2)
    std::string json_buf;  // pre-reserved to MAX_MSG — no RT heap allocation (FR-RTS-2)
    size_t block_count{0};

    ScopeState() {
        in.reserve(SCOPE_SAMPLES_MAX);
        out.reserve(SCOPE_SAMPLES_MAX);
        out_r.reserve(SCOPE_SAMPLES_MAX);
        json_buf.reserve(SpscIpcQueue::MAX_MSG);
    }

    void reset() {
        in.clear(); out.clear(); out_r.clear(); block_count = 0;
    }

    // Decimation step for one block.
    // FR-EMU-2: decimate more aggressively as the hardware frame count grows
    // past the reference size, so the total samples accumulated over
    // SCOPE_BLOCKS blocks — and therefore the emitted message size — stays
    // roughly constant instead of scaling linearly with frames.
    // FR-DEV-52: also scale with the effect rate, so the decimated scope rate
    // stays at 48 kHz's (12 kHz) above 48 kHz — same data rate at 192 kHz —
    // and below it drops to no decimation, so an 8 kHz effect's 1 kHz tone
    // still has 8 points per cycle instead of 2.
    static size_t step_for(size_t frames, float sample_rate) {
        size_t step = SCOPE_STEP_BASE;
        if (frames > SCOPE_STEP_BASE_FRAMES) {
            step = SCOPE_STEP_BASE * frames / SCOPE_STEP_BASE_FRAMES;
        }
        if (sample_rate > 0.f) {
            const double scaled = std::round(static_cast<double>(step) * sample_rate / SCOPE_STEP_BASE_RATE);
            step = scaled < 1.0 ? 1 : static_cast<size_t>(scaled);
        }
        return step;
    }

    // True when the samples gathered so far must be sent before this block
    // is added: it would not fit under SCOPE_SAMPLES_MAX (its tail used to be
    // dropped, leaving a gap in the scope's ring), or its decimation differs
    // from theirs (one message carries one `step`).
    bool needs_flush_before(size_t frames, float sample_rate) const {
        if (in.empty()) return false;
        const size_t step = step_for(frames, sample_rate);
        if (step != step_used) return true;
        return in.size() + (frames + step - 1) / step > SCOPE_SAMPLES_MAX;
    }

    // Accumulate one block of interleaved stereo data (in_buf, out_buf each size frames*2).
    // Enforces SCOPE_SAMPLES_MAX so push_back never triggers reallocation on the RT
    // thread once the vectors have been reserved (AC-40).
    // Returns true and resets state when a full scope frame is ready (caller must emit).
    // FR-DEV-52: reference effect rate the step was tuned for.
    static constexpr double SCOPE_STEP_BASE_RATE = 48000.0;

    bool accumulate(const std::vector<float>& in_buf,
                    const std::vector<float>& out_buf,
                    size_t frames,
                    float sample_rate) {
        step_used = step_for(frames, sample_rate);
        const size_t step = step_used;

        size_t buf_samples = frames * 2;
        for (size_t i = 0; i < buf_samples; i += step * 2) {
            if (in.size() >= SCOPE_SAMPLES_MAX) break;  // hard cap — no realloc (AC-40)
            in.push_back(in_buf[i]);
            out.push_back(out_buf[i]);
            out_r.push_back(out_buf[i + 1]);
        }
        ++block_count;
        if (block_count >= SCOPE_BLOCKS) {
            block_count = 0;
            return true;
        }
        return false;
    }
};

// ---- RT-safe raw audio block hand-off (FR-EMU-10) ---------------------------
//
// The RT callback used to build scope/spectrum JSON and run the FFT inline
// (up to ~5,000 snprintf calls plus two FFTs per emission) directly on the
// audio thread's deadline. It now only memcpy's the raw interleaved in/out
// block into this SPSC ring; the non-RT drain thread in run_audio_engine()
// pops blocks and does the scope/spectrum accumulation, JSON, and FFT work.
// Mirrors SessionRecorder's enqueueBlock/audio_slots_ pattern (FR-RTS-1):
// pre-allocated slots, no heap allocation or blocking on the push() path.
struct ScopeBlockQueue {
    // 8192 frames covers all practical hardware buffer sizes (same rationale
    // as SessionRecorder::kMaxFramesPerSlot) — a block larger than this is
    // truncated rather than triggering a reallocation on the RT thread.
    static constexpr size_t kMaxFramesPerSlot = 8192;
    static constexpr size_t kSlotCount        = 64;

    struct Slot {
        std::vector<float> in_buf;   // interleaved stereo, kMaxFramesPerSlot*2
        std::vector<float> out_buf;
        size_t             frames{0};
        float              sample_rate{48000.f};
        // FR-EMU-7/FR-EMU-10: the config_generation this block's producer
        // (run_simulated()/run_realtime()) was entered with — lets the
        // drain thread discard stale-rate backlog after a mid-session
        // `config` update instead of mixing it with fresh-rate blocks. A
        // rate change stops the *producer* (device.stop() + mode-loop
        // restart) but doesn't clear whatever was already queued; without
        // this tag, up to kSlotCount old-rate blocks could still be sitting
        // in the ring and would be drained (and reflected in scope/spectrum
        // output) before any new-rate block ever arrives.
        uint64_t           config_generation{0};

        Slot() {
            in_buf.resize(kMaxFramesPerSlot * 2);
            out_buf.resize(kMaxFramesPerSlot * 2);
        }
    };

    ScopeBlockQueue() = default;

    // RT-safe: no allocation, no mutex, no blocking. Returns false (block
    // dropped, counted in `drops`) if the ring is full.
    bool push(const float* in_buf, const float* out_buf, size_t frames,
              float sample_rate, uint64_t config_generation) {
        size_t w    = write_.load(std::memory_order_relaxed);
        size_t next = (w + 1) % kSlotCount;
        if (next == read_.load(std::memory_order_acquire)) {
            drops.fetch_add(1, std::memory_order_relaxed);
            return false;
        }
        Slot& slot = slots_[w];
        size_t f   = std::min(frames, kMaxFramesPerSlot);
        std::memcpy(slot.in_buf.data(),  in_buf,  f * 2 * sizeof(float));
        std::memcpy(slot.out_buf.data(), out_buf, f * 2 * sizeof(float));
        slot.frames            = f;
        slot.sample_rate       = sample_rate;
        slot.config_generation = config_generation;
        write_.store(next, std::memory_order_release);
        return true;
    }

    // Called from the drain thread. `out` must already be default-constructed
    // (its buffers pre-sized to kMaxFramesPerSlot*2 by Slot's constructor).
    bool pop(Slot& out) {
        size_t r = read_.load(std::memory_order_relaxed);
        if (r == write_.load(std::memory_order_acquire)) return false;
        const Slot& slot = slots_[r];
        out.frames            = slot.frames;
        out.sample_rate       = slot.sample_rate;
        out.config_generation = slot.config_generation;
        std::memcpy(out.in_buf.data(),  slot.in_buf.data(),  slot.frames * 2 * sizeof(float));
        std::memcpy(out.out_buf.data(), slot.out_buf.data(), slot.frames * 2 * sizeof(float));
        read_.store((r + 1) % kSlotCount, std::memory_order_release);
        return true;
    }

    std::atomic<uint32_t> drops{0};

private:
    std::array<Slot, kSlotCount> slots_;
    std::atomic<size_t> write_{0};
    std::atomic<size_t> read_{0};
};

// FR-EMU-12: the effect now runs in block_size chunks (as small as 4 frames),
// but the scope pipeline is sized in *blocks*: ScopeBlockQueue holds
// kSlotCount blocks and the drain emits one scope message per SCOPE_BLOCKS
// blocks. Handing it tiny blocks shrinks the queue to a few milliseconds and
// multiplies the drain's JSON work, so it falls behind and drops blocks
// (gaps in the scope and in full-rate captures). The stager coalesces effect
// blocks into chunks of at least kMinFrames before pushing, which restores
// the cadence the pipeline was built for. RT-safe: configure() allocates
// (call it before the stream starts); add() only copies.
struct ScopeStager {
    static constexpr size_t kMinFrames = 256;

    void configure(size_t block_frames) {
        cap_ = std::min(kMinFrames + std::max<size_t>(block_frames, 1), ScopeBlockQueue::kMaxFramesPerSlot);
        in_.assign(cap_ * 2, 0.f);
        out_.assign(cap_ * 2, 0.f);
        n_ = 0;
    }

    void add(ScopeBlockQueue& q, const float* in, const float* out, size_t frames,
             float sample_rate, uint64_t config_generation) {
        frames = std::min(frames, cap_);
        if (n_ + frames > cap_) flush(q, sample_rate, config_generation);
        std::memcpy(in_.data() + n_ * 2, in, frames * 2 * sizeof(float));
        std::memcpy(out_.data() + n_ * 2, out, frames * 2 * sizeof(float));
        n_ += frames;
        if (n_ >= kMinFrames) flush(q, sample_rate, config_generation);
    }

private:
    void flush(ScopeBlockQueue& q, float sample_rate, uint64_t config_generation) {
        if (n_ == 0) return;
        q.push(in_.data(), out_.data(), n_, sample_rate, config_generation);
        n_ = 0;
    }

    std::vector<float> in_, out_;
    size_t cap_{0};
    size_t n_{0};
};

// ---- Input generator feed (FR-GEN-3) ------------------------------------------

// Audio-thread side of the generator: reads the EmulatorState atomics once per block,
// (re)configures the InputGenerator when the selection or generation changed, applies
// parameter changes without resetting phase, and renders. No allocation, lock or syscall.
struct GeneratorFeed {
    daisy_emu::InputGenerator gen;
    int                       kind_seen{-1};
    uint64_t                  generation_seen{0};
    daisy_emu::GenParams      params_seen{};

    // Returns false when no generator is selected (caller keeps its own input).
    bool render(float sample_rate, size_t frames, float* interleaved_out) {
        const int kind = g_state.gen_kind.load();
        if (kind < 0) { kind_seen = -1; return false; }

        daisy_emu::GenParams p;
        p.freq      = g_state.gen_freq.load();
        p.amp       = g_state.gen_amp.load();
        p.pink      = g_state.gen_pink.load();
        p.from      = g_state.gen_from.load();
        p.to        = g_state.gen_to.load();
        p.time      = g_state.gen_time.load();
        p.period_ms = g_state.gen_period_ms.load();
        const uint64_t generation = g_state.gen_generation.load(std::memory_order_relaxed);

        if (kind != kind_seen || generation != generation_seen) {
            gen.configure(static_cast<daisy_emu::GenKind>(kind), p, sample_rate);
            kind_seen = kind;
            generation_seen = generation;
        } else if (p.freq != params_seen.freq || p.amp != params_seen.amp || p.pink != params_seen.pink
                   || p.from != params_seen.from || p.to != params_seen.to
                   || p.time != params_seen.time || p.period_ms != params_seen.period_ms) {
            gen.setParams(p);
        }
        params_seen = p;
        gen.render(interleaved_out, frames);
        return true;
    }
};

// ---- Simulated mode loop ----------------------------------------------------

// FR-DEV-52: `sample_rate` is the effect rate (generators, WAV, scope, the
// effect callback); `device_rate` is the host output stream's rate. The
// RateAdapter resamples between them (bypassed when equal).
static void run_simulated(float sample_rate,
                          float device_rate,
                          size_t block_size,
                          std::vector<float>& in_buf,
                          std::vector<float>& out_buf,
                          std::vector<float>& in_ch0,
                          std::vector<float>& in_ch1,
                          std::vector<float>& out_ch0,
                          std::vector<float>& out_ch1,
                          ScopeBlockQueue& scope_queue) {
    double phase = 0.0;
    GeneratorFeed generator_feed;

    // WAV playhead (M9): fractional read position and generation counter.
    double   wav_pos      = 0.0;
    uint64_t wav_gen_seen = g_state.wav_generation.load();

    // FR-EMU-7: snapshot of config_generation at entry — process_one_block()
    // and the CoreAudio-wait predicate below both compare against this to
    // detect a `config` IPC update and return/restart with fresh sample_rate/
    // block_size instead of running the rest of the session on stale values.
    uint64_t cfg_gen_seen = g_state.config_generation.load();

    // FR-EMU-4: track the recorder's active() edge so a record_error is
    // reported once promptly per session rather than either never firing
    // (checked only at recordStop) or re-firing every block indefinitely.
    bool recorder_was_active   = false;
    bool recorder_error_reported = false;

    // FR-EMU-12: coalesces block_size effect blocks for the scope pipeline.
    ScopeStager scope_stager;
    scope_stager.configure(block_size);

    // Process one block of audio: generate input, run effect, emit scope/FFT.
    // Also writes the computed output into out_buf so the caller can forward
    // it to an audio device. Returns false when the simulated mode should exit.
    auto process_one_block = [&](size_t frames) -> bool {
        if (static_cast<AudioMode>(g_state.audio_mode.load()) != AudioMode::Simulated)
            return false;
        // FR-EMU-7: a `config` update since this loop was entered — return
        // so the caller (the fallback silent loop, or the CoreAudio-wait
        // predicate below) restarts run_simulated() with freshly re-read
        // sample_rate/block_size rather than continuing on stale values.
        if (g_state.config_generation.load(std::memory_order_relaxed) != cfg_gen_seen)
            return false;

        if (!g_state.transport_running.load()) return true;

        // --- Input generation: replay (M14) / WAV (M9) / sine ---
        if (replay_consumer_enter()) {
            // RT-safe (FR-RTS-3): popBlock only pops from a pre-filled ring —
            // no syscalls, no mutex, no heap allocation on this thread.
            // FR-RTS-7: bracketed by replay_consumer_enter()/exit(), so
            // replayStart/replayStop never close()/open() the player while
            // this thread is inside popBlock().
            ReplayEvent evbuf[SessionPlayer::kMaxEventsPerSlot];
            size_t n_events = 0;
            bool got_block = g_state.player.popBlock(in_buf.data(), frames,
                                                      evbuf, SessionPlayer::kMaxEventsPerSlot,
                                                      n_events);
            const bool replay_done = !got_block && g_state.player.done();
            replay_consumer_exit();
            if (!got_block) {
                if (replay_done) {
                    g_state.replay_active.store(false);
                    ipc_send("{\"type\":\"replayDone\"}");
                    return true;
                }
                // Reader thread hasn't produced the next block yet — output
                // silence this block rather than blocking the RT thread.
                std::fill(in_buf.begin(),
                          in_buf.begin() + static_cast<ptrdiff_t>(frames * 2), 0.f);
            } else {
                for (size_t i = 0; i < n_events; ++i) {
                    const auto& ev = evbuf[i];
                    if (ev.type == kRecTypePotEvent) {
                        if (ev.channel_or_pin < 12)
                            g_state.pot_values[ev.channel_or_pin].store(ev.value);
                    } else if (ev.type == kRecTypeButtonEvent) {
                        if (ev.channel_or_pin < EmulatorState::kNumDigitalPins)
                            g_state.button_states[ev.channel_or_pin].store(ev.pressed != 0);
                    }
                }
            }
        } else if (g_state.wav_active.load()) {
            // RT-safe (FR-RTS-3/FR-RTS-6): the hazard-pointer acquire
            // publishes the buffer this block reads and re-checks it is still
            // current, so the IPC thread (WavRetirer) can never free it
            // mid-read; released as soon as the block is filled.
            const WavData* wav = wav_reader_acquire();
            uint64_t gen = g_state.wav_generation.load();
            if (gen != wav_gen_seen) { wav_gen_seen = gen; wav_pos = 0.0; }
            if (wav && !wav->empty()) {
                wav_fill_stereo_block(*wav, wav_pos, g_state.wav_loop.load(),
                                      sample_rate, frames, in_buf.data());
            } else {
                std::fill(in_buf.begin(),
                          in_buf.begin() + static_cast<ptrdiff_t>(frames * 2), 0.f);
            }
            wav_reader_release();
        } else if (generator_feed.render(sample_rate, frames, in_buf.data())) {
            // FR-GEN-3: a selected generator replaces the sine branch (replay and WAV keep priority).
        } else {
            const float freq = g_state.sine_freq.load();
            const float amp  = g_state.sine_amp.load();
            for (size_t i = 0; i < frames; ++i) {
                float s = amp * static_cast<float>(std::sin(2.0 * M_PI * phase));
                in_buf[2 * i]     = s;
                in_buf[2 * i + 1] = s;
                phase += static_cast<double>(freq) / static_cast<double>(sample_rate);
                if (phase >= 1.0) phase -= 1.0;
            }
        }

        // Record input block (M14 / FR-RTS-1): enqueueBlock is RT-safe (SPSC, no mutex).
        g_state.recorder.enqueueBlock(in_buf.data(), frames);

        // FR-EMU-4: surface a drain-thread write failure (ENOSPC/EIO) promptly
        // instead of only at the next explicit recordStop. active()'s
        // false→true edge re-arms reporting for each new recording session.
        bool rec_active_now = g_state.recorder.active();
        if (rec_active_now && !recorder_was_active) recorder_error_reported = false;
        recorder_was_active = rec_active_now;
        if (g_state.recorder.hasWriteError() && !recorder_error_reported) {
            recorder_error_reported = true;
            ipc_send("{\"type\":\"event\",\"kind\":\"record_error\"}");
        }

        std::fill(out_buf.begin(), out_buf.begin() + static_cast<ptrdiff_t>(frames * 2), 0.f);

        // FR-QA-EMU-3: re-read both callback pointers each block instead of
        // latching a single overload for the process lifetime, so a
        // StartAudio() call made after the engine has already started takes
        // effect on the next block rather than being ignored.
        auto block_cb = g_state.block_cb.load(std::memory_order_relaxed);
        if (block_cb) {
            for (size_t i = 0; i < frames; ++i) {
                in_ch0[i] = in_buf[2 * i];
                in_ch1[i] = in_buf[2 * i + 1];
            }
            std::fill(out_ch0.begin(), out_ch0.begin() + static_cast<ptrdiff_t>(frames), 0.f);
            std::fill(out_ch1.begin(), out_ch1.begin() + static_cast<ptrdiff_t>(frames), 0.f);

            const float* in_ptrs[2]  = { in_ch0.data(), in_ch1.data() };
            float*       out_ptrs[2] = { out_ch0.data(), out_ch1.data() };
            block_cb(in_ptrs, out_ptrs, frames);

            for (size_t i = 0; i < frames; ++i) {
                out_buf[2 * i]     = out_ch0[i];
                out_buf[2 * i + 1] = out_ch1[i];
            }
        } else {
            auto interleaving_cb = g_state.interleaving_cb.load(std::memory_order_relaxed);
            if (interleaving_cb) interleaving_cb(in_buf.data(), out_buf.data(), frames * 2);
        }

        scan_output_and_notify(out_buf, frames * 2);

        const float vol_s = g_state.output_volume.load();
        if (vol_s != 1.f) {
            for (size_t i = 0; i < frames * 2; ++i) out_buf[i] *= vol_s;
        }

        // FR-EMU-10: hand the raw block to the non-RT drain thread instead of
        // accumulating/JSON-building/FFT-ing inline — see ScopeBlockQueue.
        scope_stager.add(scope_queue, in_buf.data(), out_buf.data(), frames, sample_rate, cfg_gen_seen);
        return true;
    };

    // Try to open an output-only CoreAudio device so the effect is audible
    // from speakers without requiring microphone permission.
    std::unique_ptr<AudioDevice> device_owner = make_audio_device();
    AudioDevice& device = *device_owner;

    // Work buffers are sized before the stream starts (below) from the backend's
    // maximum callback size; the callback never resizes them (FR-WIN-AUD-2).
    //
    // FR-EMU-12: the device delivers at least 256 frames per callback (see
    // hw_buf), but on hardware the effect always gets exactly block_size
    // frames. The adapter runs process_one_block(block_size) as many times as
    // the device's frames require and hands back buffered output, adding at
    // most one block of latency. FR-DEV-52: it also resamples the effect-rate
    // output to the device rate.
    RateAdapter adapter;
    bool adapter_exit = false;  // process_one_block asked to leave this mode
    auto ca_process = [&](const float* /*ca_in*/, float* ca_out, size_t frames) {
        if (adapter_exit || !g_state.transport_running.load()) {
            // Stopped transport (or leaving the mode): silence, and drop any
            // buffered audio so it is not played when the transport resumes.
            if (!adapter_exit && !process_one_block(block_size)) adapter_exit = true;  // keeps the mode/config exit checks live
            std::fill(ca_out, ca_out + frames * 2, 0.f);
            adapter.reset();
            return;
        }
        adapter.run(nullptr, ca_out, frames, [&](const float* /*blk_in*/, float* blk_out) {
            if (adapter_exit) return;  // output stays zeroed
            if (!process_one_block(block_size)) { adapter_exit = true; return; }
            if (g_state.transport_running.load())
                std::memcpy(blk_out, out_buf.data(), block_size * 2 * sizeof(float));
        });
        if (adapter_exit) std::fill(ca_out, ca_out + frames * 2, 0.f);
    };

    // Never request fewer than 256 frames from CoreAudio in simulated mode.
    // Very small block sizes (e.g. 4) cause ~12 000 callbacks/s, overwhelming
    // the kernel scheduler and producing xrun distortion. The adapter above
    // re-blocks each device callback into block_size effect calls (FR-EMU-12).
    const size_t hw_buf = std::max(block_size, size_t(256));
    // Size every work buffer for the largest callback the backend can deliver
    // before the stream starts (non-RT); the silent fallback loop below needs
    // block_size frames, which hw_buf >= block_size already covers.
    {
        const size_t cap = device.maxCallbackFrames(static_cast<uint32_t>(hw_buf));
        if (cap * 2 > in_buf.size()) {
            in_buf.resize(cap * 2, 0.f);
            out_buf.resize(cap * 2, 0.f);
            in_ch0.resize(cap, 0.f);
            in_ch1.resize(cap, 0.f);
            out_ch0.resize(cap, 0.f);
            out_ch1.resize(cap, 0.f);
        }
        adapter.configure(block_size, cap, static_cast<uint32_t>(device_rate),
                          static_cast<uint32_t>(sample_rate));
    }
    bool audio_started = device.start_output_only(
        static_cast<uint32_t>(device_rate),
        static_cast<uint32_t>(hw_buf),
        ca_process);

    if (!audio_started) {
        // No audio output device available (headless / CI). Fall back to the
        // original silent software loop — scope/FFT still work over IPC.
        std::fprintf(stderr, "[daisy-emu] No output device — running silent simulated loop\n");

        auto block_ns = static_cast<long long>(
            static_cast<double>(block_size) / static_cast<double>(sample_rate) * 1e9);

        while (!g_state.shutdown.load()) {
            auto t0 = std::chrono::steady_clock::now();
            if (!process_one_block(block_size)) break;
            if (!g_state.transport_running.load()) {
                std::this_thread::sleep_for(std::chrono::milliseconds(5));
            } else {
                // Subtract elapsed execution time so WAV playback rate tracks wall
                // clock within ±5% under sustained CPU load (AC-54).
                auto elapsed_ns = std::chrono::duration_cast<std::chrono::nanoseconds>(
                    std::chrono::steady_clock::now() - t0).count();
                long long sleep_ns = block_ns - elapsed_ns;
                if (sleep_ns > 0)
                    std::this_thread::sleep_for(std::chrono::nanoseconds(sleep_ns));
            }
        }
        return;
    }

    // CoreAudio is driving the loop — wait for mode change, config change, or shutdown.
    {
        std::unique_lock<std::mutex> lk(g_state.mode_mutex);
        g_state.mode_cv.wait(lk, [cfg_gen_seen] {
            return g_state.shutdown.load()
                || static_cast<AudioMode>(g_state.audio_mode.load()) != AudioMode::Simulated
                || g_state.config_generation.load(std::memory_order_relaxed) != cfg_gen_seen;
        });
    }

    // Cancel any in-progress replay when switching away from simulated mode
    // (or shutting down). A config change also lands here — run_simulated()
    // simply restarts with the new parameters — and must NOT cancel replay: a
    // client that sends `config` and then `replayStart` back-to-back has
    // already activated replay by the time this loop notices the config
    // change, so cancelling here silently dropped the replay and left the
    // sine generator running instead (only with a real output device; the
    // headless fallback loop above returns before reaching this point).
    const bool left_simulated = g_state.shutdown.load()
        || static_cast<AudioMode>(g_state.audio_mode.load()) != AudioMode::Simulated;
    if (left_simulated && g_state.replay_active.load()) {
        // FR-RTS-7: the device callback may still be inside popBlock() here
        // (device.stop() comes below) — wait for it before closing.
        replay_stop_consumer();
        std::lock_guard<std::mutex> lk(g_state.player_mutex);
        g_state.player.close();
    }

    device.stop();
}

// ---- Real-time mode loop ----------------------------------------------------

// FR-DEV-52: the duplex stream runs at `device_rate`; the effect at
// `sample_rate` (see run_simulated()).
static void run_realtime(float sample_rate,
                         float device_rate,
                         std::vector<float>& in_ch0,
                         std::vector<float>& in_ch1,
                         std::vector<float>& out_ch0,
                         std::vector<float>& out_ch1,
                         ScopeBlockQueue& scope_queue) {
    uint32_t buffer_size = static_cast<uint32_t>(g_state.rt_buffer_size.load());

    // FR-EMU-7: see run_simulated()'s cfg_gen_seen for rationale — wakes the
    // mode_cv wait below on a `config` update even though audio_mode itself
    // didn't change, so sample_rate (used for FFT bin labeling) is re-read
    // by the caller on the next entry instead of staying latched.
    uint64_t cfg_gen_seen = g_state.config_generation.load();

    std::unique_ptr<AudioDevice> device_owner = make_audio_device();
    AudioDevice& device = *device_owner;

    // State captured by the render callback (called on the real-time thread).
    // Sized up front for the largest callback the backend can deliver so the
    // callback never allocates (FR-WIN-AUD-2).
    const size_t capacity = device.maxCallbackFrames(buffer_size);
    // FR-EMU-12: the effect is called with exactly block_size frames; the
    // adapter re-blocks the device's callbacks (at most one block of latency)
    // and resamples device rate <-> effect rate (FR-DEV-52).
    const size_t block_size = std::max<size_t>(g_state.block_size.load(), 1);
    RateAdapter adapter;
    adapter.configure(block_size, capacity, static_cast<uint32_t>(device_rate),
                      static_cast<uint32_t>(sample_rate));
    ScopeStager scope_stager;
    scope_stager.configure(block_size);
    std::vector<float> in_buf(block_size * 2);
    std::vector<float> out_buf(block_size * 2);
    std::vector<float> local_in_ch0(block_size), local_in_ch1(block_size);
    std::vector<float> local_out_ch0(block_size), local_out_ch1(block_size);

    // Xrun reporting: track last reported count.
    uint32_t last_reported_xruns = 0;
    uint32_t xrun_report_blocks  = 0;

    GeneratorFeed generator_feed;

    // One effect block of exactly block_size frames (FR-EMU-12).
    auto process_rt_block = [&](const float* blk_in, float* blk_out) {
        const size_t frames = block_size;
        std::memcpy(in_buf.data(), blk_in, frames * 2 * sizeof(float));
        // FR-GEN-3: a selected generator replaces the host input in real-time mode too.
        generator_feed.render(sample_rate, frames, in_buf.data());
        std::fill(out_buf.begin(), out_buf.begin() + static_cast<ptrdiff_t>(frames * 2), 0.f);

        // FR-QA-EMU-3: re-read both callback pointers each block (see
        // run_simulated()'s processBlock lambda for rationale).
        auto block_cb = g_state.block_cb.load(std::memory_order_relaxed);
        if (block_cb) {
            for (size_t i = 0; i < frames; ++i) {
                local_in_ch0[i] = in_buf[2 * i];
                local_in_ch1[i] = in_buf[2 * i + 1];
            }
            std::fill(local_out_ch0.begin(), local_out_ch0.begin() + static_cast<ptrdiff_t>(frames), 0.f);
            std::fill(local_out_ch1.begin(), local_out_ch1.begin() + static_cast<ptrdiff_t>(frames), 0.f);

            const float* in_ptrs[2]  = { local_in_ch0.data(), local_in_ch1.data() };
            float*       out_ptrs[2] = { local_out_ch0.data(), local_out_ch1.data() };
            block_cb(in_ptrs, out_ptrs, frames);

            for (size_t i = 0; i < frames; ++i) {
                out_buf[2 * i]     = local_out_ch0[i];
                out_buf[2 * i + 1] = local_out_ch1[i];
            }
        } else {
            auto interleaving_cb = g_state.interleaving_cb.load(std::memory_order_relaxed);
            if (interleaving_cb) interleaving_cb(in_buf.data(), out_buf.data(), frames * 2);
        }

        scan_output_and_notify(out_buf, frames * 2);
        const float vol = g_state.output_volume.load();
        if (vol != 1.f) {
            for (size_t i = 0; i < frames * 2; ++i) out_buf[i] *= vol;
        }
        std::memcpy(blk_out, out_buf.data(), frames * 2 * sizeof(float));

        // FR-EMU-10: hand the raw block to the non-RT drain thread instead of
        // accumulating/JSON-building/FFT-ing inline — see ScopeBlockQueue.
        scope_stager.add(scope_queue, in_buf.data(), out_buf.data(), frames, sample_rate, cfg_gen_seen);
    };

    auto processBlock = [&](const float* ca_in, float* ca_out, size_t frames_in) {
        if (!g_state.transport_running.load()) {
            // Transport stopped — output silence, and drop buffered audio so
            // it is not played when the transport resumes.
            std::fill(ca_out, ca_out + frames_in * 2, 0.f);
            adapter.reset();
            return;
        }
        // A callback larger than the pre-sized FIFOs is clamped and its tail
        // zero-filled instead of growing buffers on the RT thread.
        adapter.run(ca_in, ca_out, frames_in, process_rt_block);

        // Latency reporting (~once per SCOPE_BLOCKS device callbacks)
        ++xrun_report_blocks;
        if (xrun_report_blocks >= ScopeState::SCOPE_BLOCKS) {
            xrun_report_blocks = 0;
            uint32_t total_xruns = g_state.xrun_count.load(std::memory_order_relaxed)
                                 + device.drainXruns();
            if (total_xruns != last_reported_xruns) {
                last_reported_xruns = total_xruns;
                char buf[128];
                std::snprintf(buf, sizeof(buf),
                    "{\"type\":\"xrun\",\"count\":%u}", total_xruns);
                ipc_send(buf);
            }
            float lat_ms = device.lastLatencyMs();
            if (lat_ms > 0.f) {
                char buf[128];
                std::snprintf(buf, sizeof(buf),
                    "{\"type\":\"latency\",\"estimatedMs\":%.2f}", static_cast<double>(lat_ms));
                ipc_send(buf);
            }
            // FR-EMU-3: AudioUnitRender failures, surfaced alongside xruns
            // rather than silently leaving the render callback's input
            // unchanged for that block.
            uint32_t render_errs = device.drainRenderErrors();
            if (render_errs > 0) {
                char buf[128];
                std::snprintf(buf, sizeof(buf),
                    "{\"type\":\"event\",\"kind\":\"render_error\",\"count\":%u}", render_errs);
                ipc_send(buf);
            }
        }
    };

    bool started = device.start(static_cast<uint32_t>(device_rate), buffer_size, processBlock);
    if (!started) {
        ipc_send("{\"type\":\"event\",\"kind\":\"realtime_unavailable\"}");
        // Fall back: switch back to simulated mode
        {
            std::lock_guard<std::mutex> lk(g_state.mode_mutex);
            g_state.audio_mode.store(0);
        }
        g_state.mode_cv.notify_all();
        return;
    }

    // FR-EMU-3: the input hardware's actual queried sample rate may diverge
    // from the rate the stream was opened at (e.g. a device that ignores the
    // requested format) — surface it instead of silently playing/recording
    // at the wrong rate. FR-DEV-52: compared with the device rate; the
    // effect rate differing from it is expected and resampled.
    float queried_sr = device.queriedInputSampleRate();
    if (queried_sr > 0.f && std::fabs(queried_sr - device_rate) > 0.5f) {
        char buf[160];
        std::snprintf(buf, sizeof(buf),
            "{\"type\":\"event\",\"kind\":\"sample_rate_mismatch\","
            "\"engineSampleRate\":%.1f,\"deviceSampleRate\":%.1f}",
            static_cast<double>(device_rate), static_cast<double>(queried_sr));
        ipc_send(buf);
    }

    // FR-WIN-AUD-6: the backend may have opened a different buffer size than
    // rt_buffer_size asked for (WASAPI shared mode, a device clamping to its
    // range) — surface it like sample_rate_mismatch. processBlock is still
    // bounded by maxCallbackFrames(), so this is informational.
    const uint32_t actual_buf = device.actualBufferFrames();
    if (actual_buf > 0 && actual_buf != buffer_size) {
        char buf[160];
        std::snprintf(buf, sizeof(buf),
            "{\"type\":\"event\",\"kind\":\"buffer_size_mismatch\","
            "\"requestedFrames\":%u,\"actualFrames\":%u}",
            static_cast<unsigned>(buffer_size), static_cast<unsigned>(actual_buf));
        ipc_send(buf);
    }

    // Block this thread until mode changes, config changes, or shutdown (FR-EMU-7)
    {
        std::unique_lock<std::mutex> lk(g_state.mode_mutex);
        g_state.mode_cv.wait(lk, [cfg_gen_seen] {
            return g_state.shutdown.load()
                || static_cast<AudioMode>(g_state.audio_mode.load()) != AudioMode::Realtime
                || g_state.config_generation.load(std::memory_order_relaxed) != cfg_gen_seen;
        });
    }

    device.stop();
}

// ---- Engine entry point -----------------------------------------------------

void run_audio_engine() {
    // FR-RTS-8: tells the shutdown watcher (wake_engine_until_exited) that
    // the engine is gone, on every return path.
    g_state.engine_exited.store(false);
    struct ExitFlag { ~ExitFlag() { g_state.engine_exited.store(true); } } exit_flag;

    // Wait for the effect to call StartAudio()
    {
        std::unique_lock<std::mutex> lk(g_state.callback_mutex);
        g_state.callback_cv.wait(lk, [] {
            return g_state.callback_set || g_state.shutdown.load();
        });
    }
    if (g_state.shutdown.load()) return;

    float  sample_rate = g_state.sample_rate.load();
    size_t block_size  = g_state.block_size.load();
    size_t max_size    = std::max(block_size, static_cast<size_t>(g_state.rt_buffer_size.load()));

    // Preallocated shared work buffers (sized for the larger of the two modes)
    std::vector<float> in_buf(max_size * 2);
    std::vector<float> out_buf(max_size * 2);
    std::vector<float> in_ch0(max_size), in_ch1(max_size);
    std::vector<float> out_ch0(max_size), out_ch1(max_size);

    // FR-EMU-10: raw audio blocks handed off by the RT callback (in either
    // mode) for scope/spectrum accumulation on the drain thread below.
    ScopeBlockQueue scope_queue;

    // Drain thread: forwards messages from the SPSC queue to the IPC socket (AC-39).
    // Runs for the lifetime of the audio engine; the mutex and ::send() stay off
    // the real-time thread. Reports ipc_queue_drops periodically (FR-QA-1).
    //
    // Also drains oled_queue (FR-DEV-14, M46) and midi_rx_queue (FR-DEV-16
    // M47, split FR-EMU-9) — SPSC queues whose producers are the effect's own
    // thread (OledDisplay::Update()) and the IPC-dispatch thread — plus
    // midi_tx_queue, a multi-producer queue (FR-EMU-13: MIDI may be sent from
    // the effect loop and the audio callback), and samples LED state
    // (FR-EMU-13: LedSampler sends `led`/`rgbLed` only when a value changed).
    // One consumer thread servicing several queues is safe: each queue's
    // contract only constrains its own producers/consumer.
    std::thread drain_thread([&]() {
        std::string msg;
        std::string oled_msg;
        LedSampler  led_sampler;
        uint32_t    led_client = g_state.client_generation.load(std::memory_order_acquire);
        auto send_led = [](const char* m) {
            std::lock_guard<std::mutex> lk(g_state.send_mutex);
            if (g_state.send_ipc) g_state.send_ipc(m);
        };
        std::string midi_tx_msg;
        std::string midi_rx_msg;
        uint32_t last_reported_drops = 0;
        int idle_ticks = 0;

        // FR-EMU-10: scope/spectrum accumulation state, owned by this thread
        // now that the RT callback only pushes raw blocks (see
        // ScopeBlockQueue). Reset whenever audio_mode OR config_generation
        // changes, mirroring the previous per-mode-loop-entry reset
        // (run_simulated()/run_realtime() each got a fresh ScopeState/
        // FftState on every entry — and FR-EMU-7 made a config_generation
        // bump alone, with no audio_mode change, trigger that same re-entry)
        // so a scope/spectrum frame never mixes samples accumulated under a
        // stale sample_rate with samples from after a config update.
        ScopeState scope;
        FftState fft;
        ScopeBlockQueue::Slot popped_block;
        // FR-SCI-14b: full-rate ring + trigger scan, fed the same blocks as scope/fft.
        ScopeCapture capture;
        ScopeCapture::Window capture_window;
        std::string capture_json;
        capture_json.reserve(ScopeCapture::kWindowFrames * 3 * 16 + 256);
        int last_seen_mode = g_state.audio_mode.load();
        uint64_t last_seen_cfg_gen = g_state.config_generation.load();

        while (!g_state.shutdown.load()) {
            bool did_work = false;
            int cur_mode = g_state.audio_mode.load();
            uint64_t cur_cfg_gen = g_state.config_generation.load();
            if (cur_mode != last_seen_mode || cur_cfg_gen != last_seen_cfg_gen) {
                last_seen_mode = cur_mode;
                last_seen_cfg_gen = cur_cfg_gen;
                scope.reset();
                fft.reset();
                capture.clear();
            }
            {
                ScopeCaptureMailbox::Action act;
                ScopeCapture::Request req;
                if (g_state.scope_capture_mailbox.take(act, req)) {
                    if (act == ScopeCaptureMailbox::Action::Arm) capture.arm(req);
                    else capture.cancel();
                }
            }
            if (scope_queue.pop(popped_block)) {
                // FR-EMU-7/FR-EMU-10: discard backlog produced under a
                // now-stale config_generation instead of accumulating it —
                // a rate change stops the producer (device.stop() + mode-
                // loop restart) but doesn't clear whatever was already
                // queued, so up to kSlotCount old-rate blocks could
                // otherwise still be drained (and reflected in scope/
                // spectrum output, at the *old* bin_hz) before any
                // new-rate block ever arrives.
                if (popped_block.config_generation == g_state.config_generation.load(std::memory_order_relaxed)) {
                    if (scope.needs_flush_before(popped_block.frames, popped_block.sample_rate)) {
                        build_scope_json(scope.in, scope.out, scope.out_r, scope.step_used, scope.json_buf);
                        drain_send(scope.json_buf);
                        scope.reset();
                    }
                    if (scope.accumulate(popped_block.in_buf, popped_block.out_buf, popped_block.frames,
                                     popped_block.sample_rate)) {
                        build_scope_json(scope.in, scope.out, scope.out_r, scope.step_used, scope.json_buf);
                        drain_send(scope.json_buf);
                        scope.reset();
                    }
                    emit_spectrum_if_ready(fft, popped_block.in_buf, popped_block.out_buf,
                                           popped_block.frames, popped_block.sample_rate);
                    if (capture.push(popped_block.in_buf.data(), popped_block.out_buf.data(),
                                     popped_block.frames, capture_window)) {
                        build_scope_capture_json(capture_window, popped_block.sample_rate, capture_json);
                        drain_send(capture_json);
                    }
                }
                did_work = true;
            }
            if (g_state.ipc_queue.pop(msg)) {
                std::lock_guard<std::mutex> lk(g_state.send_mutex);
                if (g_state.send_ipc) g_state.send_ipc(msg);
                did_work = true;
            }
            if (g_state.oled_queue.pop(oled_msg)) {
                std::lock_guard<std::mutex> lk(g_state.send_mutex);
                if (g_state.send_ipc) g_state.send_ipc(oled_msg);
                did_work = true;
            }
            const uint32_t client = g_state.client_generation.load(std::memory_order_acquire);
            if (client != led_client) {
                led_client  = client;
                led_sampler = LedSampler();
            }
            if (led_sampler.collect(send_led) > 0) did_work = true;
            if (g_state.midi_tx_queue.pop(midi_tx_msg)) {
                std::lock_guard<std::mutex> lk(g_state.send_mutex);
                if (g_state.send_ipc) g_state.send_ipc(midi_tx_msg);
                did_work = true;
            }
            if (g_state.midi_rx_queue.pop(midi_rx_msg)) {
                std::lock_guard<std::mutex> lk(g_state.send_mutex);
                if (g_state.send_ipc) g_state.send_ipc(midi_rx_msg);
                did_work = true;
            }
            if (did_work) {
                idle_ticks = 0;
            } else {
                std::this_thread::sleep_for(std::chrono::microseconds(500));
                ++idle_ticks;
                // Report drop count roughly every 500 ms of idle time.
                if (idle_ticks >= 1000) {
                    idle_ticks = 0;
                    // FR-EMU-2: fold in messages truncated for exceeding MAX_MSG
                    // alongside queue-full drops — both mean "this message
                    // didn't reach the client intact."
                    uint32_t drops = g_state.ipc_queue_drops.load(std::memory_order_relaxed)
                                   + g_state.ipc_queue.oversize_drops.load(std::memory_order_relaxed)
                                   + g_state.oled_queue_drops.load(std::memory_order_relaxed)
                                   + g_state.oled_queue.oversize_drops.load(std::memory_order_relaxed)
                                   + g_state.midi_tx_queue_drops.load(std::memory_order_relaxed)
                                   + g_state.midi_tx_queue.oversize_drops.load(std::memory_order_relaxed)
                                   + g_state.midi_rx_queue_drops.load(std::memory_order_relaxed)
                                   + g_state.midi_rx_queue.oversize_drops.load(std::memory_order_relaxed)
                                   + g_state.midi_in_drops.load(std::memory_order_relaxed)
                                   + scope_queue.drops.load(std::memory_order_relaxed);
                    if (drops != last_reported_drops) {
                        last_reported_drops = drops;
                        char buf[80];
                        std::snprintf(buf, sizeof(buf),
                            "{\"type\":\"ipc_drops\",\"count\":%u}", drops);
                        std::lock_guard<std::mutex> lk(g_state.send_mutex);
                        if (g_state.send_ipc) g_state.send_ipc(buf);
                    }
                }
            }
        }
        // Flush any remaining messages after shutdown
        while (scope_queue.pop(popped_block)) {
            if (scope.needs_flush_before(popped_block.frames, popped_block.sample_rate)) {
                build_scope_json(scope.in, scope.out, scope.out_r, scope.step_used, scope.json_buf);
                drain_send(scope.json_buf);
                scope.reset();
            }
            if (scope.accumulate(popped_block.in_buf, popped_block.out_buf, popped_block.frames,
                                     popped_block.sample_rate)) {
                build_scope_json(scope.in, scope.out, scope.out_r, scope.step_used, scope.json_buf);
                drain_send(scope.json_buf);
                scope.reset();
            }
            emit_spectrum_if_ready(fft, popped_block.in_buf, popped_block.out_buf,
                                   popped_block.frames, popped_block.sample_rate);
        }
        while (g_state.ipc_queue.pop(msg)) {
            std::lock_guard<std::mutex> lk(g_state.send_mutex);
            if (g_state.send_ipc) g_state.send_ipc(msg);
        }
        while (g_state.oled_queue.pop(oled_msg)) {
            std::lock_guard<std::mutex> lk(g_state.send_mutex);
            if (g_state.send_ipc) g_state.send_ipc(oled_msg);
        }
        led_sampler.collect(send_led);
        while (g_state.midi_tx_queue.pop(midi_tx_msg)) {
            std::lock_guard<std::mutex> lk(g_state.send_mutex);
            if (g_state.send_ipc) g_state.send_ipc(midi_tx_msg);
        }
        while (g_state.midi_rx_queue.pop(midi_rx_msg)) {
            std::lock_guard<std::mutex> lk(g_state.send_mutex);
            if (g_state.send_ipc) g_state.send_ipc(midi_rx_msg);
        }
    });

    // Outer dispatch loop: check mode and run the appropriate inner loop.
    // Each inner loop returns when mode changes, config changes, or shutdown
    // is set (FR-EMU-7).
    while (!g_state.shutdown.load()) {
        // FR-EMU-7: re-read audio configuration each outer loop iteration so
        // a `config` IPC update takes effect on the next mode-loop entry
        // instead of the values captured once at startup silently going
        // stale for the rest of the session.
        sample_rate = g_state.sample_rate.load();
        block_size  = g_state.block_size.load();
        const float device_rate = g_state.device_sample_rate.load();

        AudioMode mode = static_cast<AudioMode>(g_state.audio_mode.load());

        if (mode == AudioMode::Simulated) {
            run_simulated(sample_rate, device_rate, block_size,
                          in_buf, out_buf, in_ch0, in_ch1, out_ch0, out_ch1, scope_queue);
        } else {
            run_realtime(sample_rate, device_rate, in_ch0, in_ch1, out_ch0, out_ch1, scope_queue);
        }
    }

    drain_thread.join();
}

}  // namespace daisy_emu
