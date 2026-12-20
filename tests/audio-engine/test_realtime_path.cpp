// Real-time path regression tests (M79 / FR-WIN-AUD-4).
//
// Drives run_audio_engine() end to end against a fake audio backend
// (fake_core_audio_device.cpp) that the test thread plays "driver" for. Covers
// real-time mode, xruns, latency/render-error events, sample_rate_mismatch,
// the realtime_unavailable fallback, rt_buffer_size / audioDevice handling and
// mode switching. Written against the pre-refactor macOS implementation and
// kept green through the AudioDevice extraction.

#include "audio_engine.h"
#include "emulator_state.h"
#include "fake_audio_backend.h"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdlib>
#include <new>
#include <cstdio>
#include <string>
#include <thread>
#include <vector>

using namespace daisy_emu;
using fake_audio::g_fake;

namespace daisy_emu { EmulatorState g_state; }

// Count heap allocations made while a thread is inside an RT section
// (FR-WIN-AUD-2). Replaces the global allocation functions for this binary.
void* operator new(std::size_t n) {
    if (fake_audio::t_rt_section) ++fake_audio::t_rt_allocs;
    if (void* p = std::malloc(n ? n : 1)) return p;
    throw std::bad_alloc();
}
void operator delete(void* p) noexcept { std::free(p); }
void operator delete(void* p, std::size_t) noexcept { std::free(p); }

static int failures = 0;
#define CHECK(cond, msg) do { \
    if (!(cond)) { std::printf("  FAIL  %s\n", msg); ++failures; } \
    else         { std::printf("  PASS  %s\n", msg); } \
} while (0)

// ---- Effect callbacks (plain function pointers, as the shim stores them) -----

static std::atomic<int> g_cb_calls{0};
static std::atomic<size_t> g_cb_max_size{0};  // largest block seen, in frames
static void gain2_cb(const float* in, float* out, size_t size) {
    ++g_cb_calls;
    if (size / 2 > g_cb_max_size) g_cb_max_size = size / 2; 
    for (size_t i = 0; i < size; ++i) out[i] = in[i] * 2.f;
}

// FR-EMU-12: records every callback's frame count and writes a running
// sample counter (starting at 1, so the primed silence is distinguishable)
// to both channels, so the test can detect gaps or repeated frames.
static std::atomic<size_t> g_cnt_min{~size_t(0)};
static std::atomic<size_t> g_cnt_max{0};
static std::atomic<int>    g_cnt_calls{0};
static float               g_cnt_next = 1.f;   // touched only by the callback
static void counter_cb(const float* /*in*/, float* out, size_t size) {
    const size_t frames = size / 2;
    ++g_cnt_calls;
    if (frames < g_cnt_min) g_cnt_min = frames;
    if (frames > g_cnt_max) g_cnt_max = frames;
    for (size_t i = 0; i < frames; ++i) { out[2 * i] = g_cnt_next; out[2 * i + 1] = g_cnt_next; g_cnt_next += 1.f; }
}

// ---- Harness -----------------------------------------------------------------

template <typename Pred>
static bool wait_for(Pred pred, int timeout_ms = 3000) {
    auto deadline = std::chrono::steady_clock::now() + std::chrono::milliseconds(timeout_ms);
    while (std::chrono::steady_clock::now() < deadline) {
        if (pred()) return true;
        std::this_thread::sleep_for(std::chrono::milliseconds(2));
    }
    return pred();
}

class Harness {
public:
    explicit Harness(int audio_mode, size_t rt_buffer = 128, float rate = 48000.f,
                     uint32_t max_callback_frames = 0, size_t block = 48,
                     void (*effect)(const float*, float*, size_t) = gain2_cb) {
        g_fake.reset();
        g_fake.max_callback_frames = max_callback_frames;
        g_cb_calls = 0;
        g_cb_max_size = 0;
        g_state.shutdown = false;
        g_state.transport_running = true;
        g_state.audio_mode = audio_mode;
        g_state.sample_rate = rate;
        g_state.device_sample_rate = rate;
        g_state.block_size = block;
        g_state.rt_buffer_size = rt_buffer;
        g_state.output_volume = 1.f;
        g_state.gen_kind = -1;
        g_state.block_cb = nullptr;
        g_state.interleaving_cb = effect;
        {
            std::lock_guard<std::mutex> lk(g_state.send_mutex);
            g_state.send_ipc = [this](std::string m) {
                std::lock_guard<std::mutex> l(msg_m_);
                msgs_.push_back(std::move(m));
            };
        }
        {
            std::lock_guard<std::mutex> lk(g_state.callback_mutex);
            g_state.callback_set = true;
        }
        g_state.callback_cv.notify_all();
        thread_ = std::thread([] { run_audio_engine(); });
    }

    ~Harness() { finish(); }

    void finish() {
        if (!thread_.joinable()) return;
        g_state.shutdown = true;
        { std::lock_guard<std::mutex> lk(g_state.mode_mutex); }
        g_state.mode_cv.notify_all();
        g_state.callback_cv.notify_all();
        thread_.join();
        std::lock_guard<std::mutex> lk(g_state.send_mutex);
        g_state.send_ipc = nullptr;
    }

    // Wake the engine's mode loop after changing g_state.
    void poke() {
        { std::lock_guard<std::mutex> lk(g_state.mode_mutex); }
        g_state.mode_cv.notify_all();
    }

    std::vector<std::string> messages() {
        std::lock_guard<std::mutex> l(msg_m_);
        return msgs_;
    }

    bool has(const std::string& needle) {
        std::lock_guard<std::mutex> l(msg_m_);
        for (auto& m : msgs_) if (m.find(needle) != std::string::npos) return true;
        return false;
    }
    bool wait_msg(const std::string& needle, int timeout_ms = 3000) {
        return wait_for([&] { return has(needle); }, timeout_ms);
    }

    // Fire n blocks of `frames` frames.
    void fire_blocks(int n, size_t frames, float in_value = 0.25f) {
        for (int i = 0; i < n; ++i) g_fake.fire(frames, in_value);
    }

private:
    std::thread              thread_;
    std::mutex               msg_m_;
    std::vector<std::string> msgs_;
};

static constexpr int kScopeBlocks = 33;  // ScopeState::SCOPE_BLOCKS

// ---- Tests -------------------------------------------------------------------

static void test_realtime_start_params() {
    std::printf("\n-- real-time start: rate / buffer handling --\n");
    Harness h(1, 128, 48000.f);
    CHECK(wait_for([] { return g_fake.start_calls.load() == 1; }),
          "real-time mode opens the duplex stream (start())");
    CHECK(g_fake.last_rate == 48000, "start() receives the configured sample rate");
    CHECK(g_fake.last_buffer == 128, "start() receives rt_buffer_size as the buffer size");
    CHECK(g_fake.output_calls == 0, "real-time mode does not open an output-only stream");
}

static void test_audio_device_reconfig() {
    std::printf("\n-- audioDevice change restarts the stream --\n");
    Harness h(1, 128, 48000.f);
    wait_for([] { return g_fake.start_calls.load() == 1; });
    g_state.device_sample_rate = 44100.f;
    g_state.rt_buffer_size = 64;
    g_state.config_generation++;
    h.poke();
    CHECK(wait_for([] { return g_fake.start_calls.load() == 2; }),
          "a config change restarts the real-time stream");
    CHECK(g_fake.stop_calls >= 1, "the old stream is stopped first");
    CHECK(g_fake.last_rate == 44100, "restart uses the new device sample rate");
    CHECK(g_fake.last_buffer == 64, "restart uses the new buffer size");
}

static void test_processing_and_transport() {
    std::printf("\n-- callback processing, volume, transport --\n");
    // Block 64 with 128-frame driver callbacks: two effect blocks per callback.
    Harness h(1, 128, 48000.f, 0, 64);
    wait_for([] { return g_fake.running(); });
    std::vector<float> out(128 * 2, -1.f);

    g_fake.fire(128, 0.25f, out.data());
    CHECK(g_cb_calls == 2, "the effect runs once per full block, not once per driver callback (FR-EMU-12)");
    CHECK(out[0] == 0.f && out[127] == 0.f && out[128] == 0.5f && out[255] == 0.5f,
          "output is delayed by one primed block of silence, then the effect output follows (gain x2)");

    g_fake.fire(128, 0.25f, out.data());
    CHECK(out[0] == 0.5f && out[255] == 0.5f, "effect output reaches the driver buffer (gain x2)");

    g_state.output_volume = 0.5f;
    g_fake.fire(128, 0.25f, out.data());
    g_fake.fire(128, 0.25f, out.data());
    CHECK(out[0] == 0.25f, "master output volume is applied");
    g_state.output_volume = 1.f;

    const int calls_before = g_cb_calls;
    g_state.transport_running = false;
    g_fake.fire(128, 0.25f, out.data());
    CHECK(out[0] == 0.f && out[255] == 0.f, "stopped transport (breakpoint mute) outputs silence");
    CHECK(g_cb_calls == calls_before, "the effect callback is not invoked while muted");

    g_state.transport_running = true;
    g_fake.fire(128, 0.25f, out.data());
    CHECK(out[0] == 0.f && out[128] == 0.5f && out[255] == 0.5f,
          "audio resumes when the transport restarts, without replaying stale buffered audio");

    std::vector<float> small(37 * 2, -1.f);
    g_fake.fire(37, 0.25f, small.data());
    CHECK(small[0] == 0.5f && small[73] == 0.5f, "a callback smaller than the block size still gets output");
}

static bool all_equal(const std::vector<float>& v, size_t from, size_t to, float x) {
    for (size_t i = from; i < to; ++i) if (v[i] != x) return false;
    return true;
}

static void test_no_rt_allocation_and_oversize() {
    std::printf("\n-- no heap allocation on the RT callback; oversized callbacks (FR-WIN-AUD-2) --\n");
    {
        Harness h(1, 128);
        wait_for([] { return g_fake.running(); });
        std::vector<float> out(128 * 2, 0.f);
        g_fake.fire(128, 0.25f, out.data());   // warm-up
        g_fake.fire(128, 0.25f, out.data());
        CHECK(g_fake.last_fire_allocs == 0, "a normal real-time callback does not allocate");

        // Larger than the backend's reported maximum: clamped, tail zero-filled.
        std::vector<float> big(1000 * 2, -1.f);
        g_fake.fire(1000, 0.25f, big.data());
        CHECK(g_fake.last_fire_allocs == 0, "an oversized real-time callback does not allocate");
        CHECK(g_cb_max_size == 48, "the effect only ever sees the configured block size (FR-EMU-12)");
        CHECK(all_equal(big, 0, 128 * 2, 0.5f), "the in-capacity head of an oversized callback is processed");
        CHECK(all_equal(big, 128 * 2, 1000 * 2, 0.f), "the tail beyond capacity is zero-filled");
    }
    {
        // A backend reporting a larger maximum gets buffers sized for it up front.
        Harness h(1, 128, 48000.f, 512);
        wait_for([] { return g_fake.running(); });
        std::vector<float> out(400 * 2, -1.f);
        g_fake.fire(400, 0.25f, out.data());   // first callback carries the primed block
        g_fake.fire(400, 0.25f, out.data());
        CHECK(g_fake.last_fire_allocs == 0, "a callback up to maxCallbackFrames() does not allocate");
        CHECK(g_cb_max_size == 48, "a large callback is processed as configured-size blocks (FR-EMU-12)");
        CHECK(all_equal(out, 0, 400 * 2, 0.5f), "and its whole output is written");
    }
    {
        // Simulated (output-only) mode shares the guarantee.
        Harness h(0);
        wait_for([] { return g_fake.running(); });
        std::vector<float> out(2000 * 2, -1.f);
        g_fake.fire(256, 0.f, out.data());
        g_fake.fire(2000, 0.f, out.data());
        CHECK(g_fake.last_fire_allocs == 0, "an oversized simulated-mode callback does not allocate");
        CHECK(g_cb_max_size == 48, "simulated mode calls the effect with the configured block size (FR-EMU-12)");
        CHECK(all_equal(out, 256 * 2, 2000 * 2, 0.f), "simulated mode zero-fills the tail beyond capacity");
    }
}

static void test_xruns() {
    std::printf("\n-- xrun reporting --\n");
    {
        Harness h(1);
        wait_for([] { return g_fake.running(); });
        g_fake.pending_xruns = 3;
        h.fire_blocks(kScopeBlocks, 128);
        CHECK(h.wait_msg("{\"type\":\"xrun\",\"count\":3}"), "driver xruns are reported as an xrun message");
    }
    {
        Harness h(1);
        wait_for([] { return g_fake.running(); });
        h.fire_blocks(kScopeBlocks * 2, 128);
        std::this_thread::sleep_for(std::chrono::milliseconds(50));
        CHECK(!h.has("\"type\":\"xrun\""), "no xrun message without xruns");
    }
}

static void test_latency_and_render_errors() {
    std::printf("\n-- latency and render_error events --\n");
    {
        Harness h(1);
        wait_for([] { return g_fake.running(); });
        g_fake.latency_ms = 4.5f;
        h.fire_blocks(kScopeBlocks, 128);
        CHECK(h.wait_msg("{\"type\":\"latency\",\"estimatedMs\":4.50}"), "latency event carries lastLatencyMs()");
    }
    {
        Harness h(1);
        wait_for([] { return g_fake.running(); });
        h.fire_blocks(kScopeBlocks, 128);
        std::this_thread::sleep_for(std::chrono::milliseconds(50));
        CHECK(!h.has("\"type\":\"latency\""), "no latency event while latency is unknown (0)");
        CHECK(!h.has("render_error"), "no render_error event without render errors");
    }
    {
        Harness h(1);
        wait_for([] { return g_fake.running(); });
        g_fake.pending_render_errors = 2;
        h.fire_blocks(kScopeBlocks, 128);
        CHECK(h.wait_msg("{\"type\":\"event\",\"kind\":\"render_error\",\"count\":2}"),
              "render errors surface as a render_error event");
    }
}

static void test_sample_rate_mismatch() {
    std::printf("\n-- sample_rate_mismatch --\n");
    {
        Harness h(1, 128, 48000.f);
        // The engine reads queriedInputSampleRate() right after start(); the
        // knob must be set before that, so restart the stream via a config bump.
        wait_for([] { return g_fake.start_calls.load() == 1; });
        g_fake.queried_rate = 44100.f;
        g_state.config_generation++;
        h.poke();
        CHECK(h.wait_msg("\"kind\":\"sample_rate_mismatch\",\"engineSampleRate\":48000.0,\"deviceSampleRate\":44100.0"),
              "a device rate different from the engine rate raises sample_rate_mismatch");
    }
    {
        Harness h(1, 128, 48000.f);
        wait_for([] { return g_fake.start_calls.load() == 1; });
        g_fake.queried_rate = 48000.f;
        g_state.config_generation++;
        h.poke();
        wait_for([] { return g_fake.start_calls.load() == 2; });
        std::this_thread::sleep_for(std::chrono::milliseconds(50));
        CHECK(!h.has("sample_rate_mismatch"), "matching rates raise no sample_rate_mismatch");
    }
}

static void test_buffer_size_mismatch() {
    std::printf("\n-- buffer_size_mismatch (FR-WIN-AUD-6) --\n");
    {
        Harness h(1, 128, 48000.f);
        // Like sample_rate_mismatch: the engine reads actualBufferFrames() right
        // after start(), so set the knob and restart via a config bump.
        wait_for([] { return g_fake.start_calls.load() == 1; });
        g_fake.actual_buffer = 480;
        g_state.config_generation++;
        h.poke();
        CHECK(h.wait_msg("{\"type\":\"event\",\"kind\":\"buffer_size_mismatch\","
                         "\"requestedFrames\":128,\"actualFrames\":480}"),
              "a backend opening a different buffer size raises buffer_size_mismatch");
    }
    {
        Harness h(1, 128, 48000.f);
        wait_for([] { return g_fake.start_calls.load() == 1; });
        g_fake.actual_buffer = 128;
        g_state.config_generation++;
        h.poke();
        wait_for([] { return g_fake.start_calls.load() == 2; });
        std::this_thread::sleep_for(std::chrono::milliseconds(50));
        CHECK(!h.has("buffer_size_mismatch"), "a matching buffer size raises no buffer_size_mismatch");
    }
    {
        Harness h(1, 128, 48000.f);
        wait_for([] { return g_fake.start_calls.load() == 1; });
        std::this_thread::sleep_for(std::chrono::milliseconds(50));
        CHECK(!h.has("buffer_size_mismatch"), "an unknown actual buffer size (0) raises nothing");
    }
}

static void test_realtime_unavailable_fallback() {
    std::printf("\n-- realtime_unavailable fallback --\n");
    Harness h(1);
    // start() failure must be injected before the engine thread reaches it.
    // Harness resets the fake in its ctor, so poke a restart with the knob set.
    wait_for([] { return g_fake.start_calls.load() == 1; });
    g_fake.duplex_ok = false;
    g_state.config_generation++;
    h.poke();
    CHECK(h.wait_msg("{\"type\":\"event\",\"kind\":\"realtime_unavailable\"}"),
          "a failed duplex start() emits realtime_unavailable");
    CHECK(wait_for([] { return g_state.audio_mode.load() == 0; }),
          "the engine falls back to simulated mode");
    CHECK(wait_for([] { return g_fake.output_calls.load() >= 1; }),
          "simulated mode opens an output-only stream after the fallback");
}

static void test_mode_switching() {
    std::printf("\n-- mode switching --\n");
    Harness h(1, 128, 48000.f);
    wait_for([] { return g_fake.start_calls.load() == 1; });

    g_state.audio_mode = 0;
    h.poke();
    CHECK(wait_for([] { return g_fake.output_calls.load() == 1; }),
          "switching to simulated mode opens an output-only stream");
    CHECK(g_fake.stop_calls >= 1, "the real-time stream is stopped on the switch");
    CHECK(g_fake.last_buffer == 256, "simulated mode never requests fewer than 256 frames");
    CHECK(g_fake.last_rate == 48000, "simulated mode uses the configured sample rate");

    std::vector<float> out(256 * 2, 0.f);
    CHECK(wait_for([] { return g_fake.running(); }), "output-only stream is running");
    g_fake.fire(256, 0.f, out.data());
    bool nonzero = false;
    for (float s : out) if (s != 0.f) { nonzero = true; break; }
    CHECK(nonzero, "simulated mode feeds the generated input through the effect to the driver");

    g_state.audio_mode = 1;
    h.poke();
    CHECK(wait_for([] { return g_fake.start_calls.load() == 2; }),
          "switching back to real-time reopens the duplex stream");
}

static void test_simulated_silent_fallback() {
    std::printf("\n-- output-only failure: silent software loop --\n");
    Harness h(0);
    wait_for([] { return g_fake.output_calls.load() >= 1; });
    // output_ok defaulted to true in the ctor; force the failure path by
    // restarting with the knob cleared.
    g_fake.output_ok = false;
    g_state.config_generation++;
    h.poke();
    CHECK(wait_for([] { return g_fake.output_calls.load() == 2; }),
          "a config change retries the output-only stream");
    CHECK(wait_for([] { return g_cb_calls.load() > 10; }),
          "without an output device the software loop still drives the effect callback");
    h.finish();
    CHECK(true, "the silent loop exits cleanly on shutdown");
}

// FR-EMU-12: whatever the driver delivers, every effect call gets exactly the
// configured block size, and the output stream has no gaps or repeats.
static void reblock_case(int mode, size_t block, const std::vector<size_t>& callbacks, const char* label) {
    g_cnt_min = ~size_t(0); g_cnt_max = 0; g_cnt_calls = 0; g_cnt_next = 1.f;
    Harness h(mode, 256, 48000.f, 0, block, counter_cb);
    wait_for([] { return g_fake.running(); });
    std::vector<float> stream;
    size_t total = 0;
    for (size_t frames : callbacks) {
        std::vector<float> out(frames * 2, -1.f);
        g_fake.fire(frames, 0.f, out.data());
        stream.insert(stream.end(), out.begin(), out.end());
        total += frames;
    }
    h.finish();
    char msg[200];
    std::snprintf(msg, sizeof(msg), "%s: every callback has exactly %zu frames", label, block);
    CHECK(g_cnt_calls > 0 && g_cnt_min == block && g_cnt_max == block, msg);
    std::snprintf(msg, sizeof(msg), "%s: %zu frames in -> %zu full blocks processed", label, total, total / block);
    CHECK(static_cast<size_t>(g_cnt_calls.load()) == total / block, msg);
    // Leading silence of at most one block, then 1, 2, 3, ... with no gap or repeat.
    size_t i = 0;
    while (i < total && stream[2 * i] == 0.f) ++i;
    bool seq_ok = i <= block;
    for (float expect = 1.f; i < total; ++i, expect += 1.f) {
        if (stream[2 * i] != expect || stream[2 * i + 1] != expect) { seq_ok = false; break; }
    }
    std::snprintf(msg, sizeof(msg), "%s: output is continuous (<= one block of latency, no gaps or repeats)", label);
    CHECK(seq_ok, msg);
}

static void test_block_size_reblocking() {
    std::printf("\n-- effect always receives the configured block size (FR-EMU-12) --\n");
    const std::vector<size_t> fixed(12, 256);
    const std::vector<size_t> varying = {256, 37, 200, 1, 256, 129, 64, 255, 3, 250, 256, 100};
    for (size_t block : {size_t(4), size_t(48), size_t(512)}) {
        char label[80];
        std::snprintf(label, sizeof(label), "real-time, block %zu, 256-frame driver", block);
        reblock_case(1, block, fixed, label);
        std::snprintf(label, sizeof(label), "real-time, block %zu, varying driver", block);
        reblock_case(1, block, varying, label);
        std::snprintf(label, sizeof(label), "simulated, block %zu, 256-frame driver", block);
        reblock_case(0, block, fixed, label);
    }
}

// ---- FR-DEV-52: effect rate vs device rate ------------------------------------

static void test_effect_rate_domains() {
    std::printf("\n-- effect rate vs device rate (FR-DEV-52) --\n");
    {
        // Real-time: 96 kHz effect on a 48 kHz device.
        Harness h(1, 128, 48000.f);
        wait_for([] { return g_fake.start_calls.load() == 1; });
        g_state.sample_rate = 96000.f;
        g_fake.queried_rate = 48000.f;
        g_state.config_generation++;
        h.poke();
        CHECK(wait_for([] { return g_fake.start_calls.load() == 2 && g_fake.running(); }),
              "an effect-rate change restarts the real-time stream");
        CHECK(g_fake.last_rate == 48000, "the device stream stays at the device rate (48 kHz)");
        const int before = g_cb_calls.load();
        std::vector<float> out(128 * 2, 0.f);
        for (int i = 0; i < 300; ++i) g_fake.fire(128, 0.25f, out.data());
        const int calls = g_cb_calls.load() - before;
        // 300 × 128 device frames = 76 800 effect frames at 2× = 1600 blocks of 48 (minus the kernel delay).
        char m[120];
        std::snprintf(m, sizeof(m), "a 96 kHz effect runs twice per 48 kHz frame count (%d blocks, expected ≈1600)", calls);
        CHECK(calls >= 1590 && calls <= 1601, m);
        CHECK(g_cb_max_size == 48, "the effect still gets exact 48-frame blocks");
        CHECK(g_fake.last_fire_allocs == 0, "the resampled real-time callback does not allocate");
        CHECK(std::fabs(out[0] - 0.5f) < 0.01f && std::fabs(out[255] - 0.5f) < 0.01f,
              "DC input comes back through the effect (gain ×2) at the device rate");
        CHECK(!h.has("sample_rate_mismatch"),
              "a device opened at the device rate raises no sample_rate_mismatch");
    }
    {
        // Simulated: 8 kHz effect, output-only stream at the device rate.
        Harness h(0, 128, 48000.f);
        wait_for([] { return g_fake.output_calls.load() == 1; });
        g_state.sample_rate = 8000.f;
        g_state.config_generation++;
        h.poke();
        CHECK(wait_for([] { return g_fake.output_calls.load() == 2 && g_fake.running(); }),
              "an effect-rate change restarts the simulated output stream");
        CHECK(g_fake.last_rate == 48000, "the simulated output stream runs at the device rate");
        const int before = g_cb_calls.load();
        for (int i = 0; i < 300; ++i) g_fake.fire(256, 0.f);
        const int calls = g_cb_calls.load() - before;
        // 300 × 256 = 76 800 device frames → 12 800 effect frames = ≈266 blocks of 48.
        char m[120];
        std::snprintf(m, sizeof(m), "an 8 kHz effect runs at 1/6 of the device frame count (%d blocks, expected ≈266)", calls);
        CHECK(calls >= 262 && calls <= 267, m);
        CHECK(g_fake.last_fire_allocs == 0, "the resampled simulated callback does not allocate");
    }
    g_state.sample_rate = 48000.f;
}

// FR-DEV-52 task 3: a 1 kHz generator reads 1 kHz on the scope time base
// (effect rate / step) and on the spectrum axis (peak bin × binHz) whatever
// the effect rate.
static std::vector<double> json_array(const std::string& m, const std::string& key) {
    std::vector<double> v;
    const auto k = m.find("\"" + key + "\":[");
    if (k == std::string::npos) return v;
    const char* p = m.c_str() + k + key.size() + 4;
    while (*p && *p != ']') {
        char* end = nullptr;
        v.push_back(std::strtod(p, &end));
        if (end == p) break;
        p = end;
        if (*p == ',') ++p;
    }
    return v;
}

static double json_num(const std::string& m, const std::string& key) {
    const auto k = m.find("\"" + key + "\":");
    return k == std::string::npos ? -1.0 : std::strtod(m.c_str() + k + key.size() + 3, nullptr);
}

static double zero_cross_freq(const std::vector<double>& x, double rate) {
    double first = -1, last = -1; long n = 0;
    for (size_t i = 1; i < x.size(); ++i)
        if (x[i - 1] < 0 && x[i] >= 0) {
            const double t = (i - 1) + x[i - 1] / (x[i - 1] - x[i]);
            if (first < 0) first = t;
            last = t; ++n;
        }
    return n >= 2 ? (n - 1) / (last - first) * rate : 0.0;
}

static void test_generator_scope_spectrum_at_effect_rate() {
    std::printf("\n-- ~1 kHz generator on the scope and spectrum at 8 / 48 / 192 kHz --\n");
    // 997 Hz, not 1000: a whole number of 1 kHz cycles fits every scope
    // chunk, which would hide a dropped tail from the period check below.
    constexpr double kF = 997.0;
    struct Case { float rate; int expect_step; };
    for (Case c : {Case{8000.f, 1}, Case{48000.f, 4}, Case{192000.f, 16}}) {
        Harness h(0, 128, 48000.f);
        wait_for([] { return g_fake.output_calls.load() == 1; });
        g_state.sample_rate = c.rate;
        g_state.gen_freq = static_cast<float>(kF);
        g_state.gen_amp = 0.5f;
        g_state.gen_kind = 0;  // GenKind::Sine
        g_state.gen_generation++;
        g_state.config_generation++;
        h.poke();
        wait_for([] { return g_fake.output_calls.load() == 2 && g_fake.running(); });

        std::string scope, spectrum;
        int n_seen = 0;
        for (int i = 0; i < 3000 && (n_seen < 3 || spectrum.empty()); ++i) {
            g_fake.fire(256, 0.f);
            // Paced (256 frames ≈ 5.3 ms of real time): an unpaced burst
            // overruns ScopeBlockQueue, whose drops would read as gaps.
            std::this_thread::sleep_for(std::chrono::milliseconds(1));
            if (i % 20 == 19) {
                n_seen = 0;
                for (const auto& m : h.messages()) {
                    if (m.find("\"type\":\"scope\"") != std::string::npos
                        && json_num(m, "step") == c.expect_step) { scope = m; ++n_seen; }
                    if (m.find("\"type\":\"spectrum\"") != std::string::npos) spectrum = m;
                }
            }
        }
        char msg[160];
        const double step = json_num(scope, "step");
        std::snprintf(msg, sizeof(msg), "scope at %.0f Hz decimates by %d (got %.0f)", c.rate, c.expect_step, step);
        CHECK(step == c.expect_step, msg);
        const double f_scope = step > 0 ? zero_cross_freq(json_array(scope, "in"), c.rate / step) : 0.0;
        std::snprintf(msg, sizeof(msg), "scope time base at %.0f Hz reads %.1f Hz (997 Hz ±1%%)", c.rate, f_scope);
        CHECK(std::fabs(f_scope - kF) < 10.0, msg);

        // Consecutive scope messages join without a gap: every period between
        // rising zero crossings of the joined stream is one 1 kHz cycle. A
        // dropped tail shifts the phase at the join and breaks one period.
        std::vector<double> joined;
        size_t n_scope = 0;
        for (const auto& m : h.messages()) {
            if (m.find("\"type\":\"scope\"") == std::string::npos) continue;
            if (json_num(m, "step") != c.expect_step) continue;
            const auto v = json_array(m, "in");
            joined.insert(joined.end(), v.begin(), v.end());
            ++n_scope;
        }
        const double period = (c.rate / c.expect_step) / kF;  // samples per cycle
        double prev = -1.0, worst = 0.0;
        for (size_t i = 1; i < joined.size(); ++i)
            if (joined[i - 1] < 0 && joined[i] >= 0) {
                const double t = (i - 1) + joined[i - 1] / (joined[i - 1] - joined[i]);
                if (prev >= 0) worst = std::max(worst, std::fabs((t - prev) - period));
                prev = t;
            }
        std::snprintf(msg, sizeof(msg), "%zu scope messages at %.0f Hz join without gaps (worst period error %.2f samples)",
                      n_scope, c.rate, worst);
        CHECK(n_scope >= 2 && worst < 0.3, msg);

        const double bin_hz = json_num(spectrum, "binHz");
        const auto   mag    = json_array(spectrum, "in_fft");
        size_t peak = 0;
        for (size_t i = 1; i < mag.size(); ++i) if (mag[i] > mag[peak]) peak = i;
        const double f_spec = peak * bin_hz;
        std::snprintf(msg, sizeof(msg), "spectrum at %.0f Hz peaks at %.1f Hz (997 Hz ± one %.1f Hz bin)",
                      c.rate, f_spec, bin_hz);
        CHECK(!mag.empty() && std::fabs(f_spec - kF) <= bin_hz, msg);
    }
    g_state.gen_kind = -1;
    g_state.sample_rate = 48000.f;
}

int main() {
    std::printf("=== Real-time path regression tests (M79 / FR-WIN-AUD-4) ===\n");
    test_realtime_start_params();
    test_audio_device_reconfig();
    test_processing_and_transport();
    test_no_rt_allocation_and_oversize();
    test_xruns();
    test_latency_and_render_errors();
    test_sample_rate_mismatch();
    test_buffer_size_mismatch();
    test_realtime_unavailable_fallback();
    test_mode_switching();
    test_simulated_silent_fallback();
    test_block_size_reblocking();
    test_effect_rate_domains();
    test_generator_scope_spectrum_at_effect_rate();
    std::printf("\nResult: %s\n", failures == 0 ? "all passed" : "FAILURES");
    return failures == 0 ? 0 : 1;
}
