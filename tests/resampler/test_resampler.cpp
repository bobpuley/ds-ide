// Resampler / RateAdapter unit tests (M104, FR-DEV-52).
//
// A 1 kHz sine at the device rate goes through a passthrough effect running
// at each v9 rate (8–192 kHz). The effect must see 1 kHz at its own rate, the
// device must get 1 kHz back at the device rate, at the same level, with
// exact effect blocks, no underrun and no heap allocation on the audio path.

#include "block_adapter.h"
#include "resampler.h"

#include <atomic>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <new>
#include <random>
#include <vector>

// ---- Heap accounting --------------------------------------------------------
static std::atomic<bool>          g_count_allocs{false};
static std::atomic<unsigned long> g_allocs{0};
void* operator new(std::size_t n) {
    if (g_count_allocs.load(std::memory_order_relaxed)) g_allocs.fetch_add(1);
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

using daisy_emu::BlockAdapter;
using daisy_emu::RateAdapter;
using daisy_emu::Resampler;

static constexpr double kPi = 3.14159265358979323846;

// Frequency of a (mono) signal from its rising zero crossings, with linear
// interpolation between samples. Skips `skip` samples of start-up.
static double measure_freq(const std::vector<float>& x, double rate, size_t skip) {
    double first = -1.0, last = -1.0;
    long   n     = 0;
    for (size_t i = skip + 1; i < x.size(); ++i) {
        if (x[i - 1] < 0.f && x[i] >= 0.f) {
            const double t = (i - 1) + x[i - 1] / (x[i - 1] - x[i]);
            if (first < 0) first = t;
            last = t;
            ++n;
        }
    }
    if (n < 2) return 0.0;
    return (n - 1) / (last - first) * rate;
}

static double rms(const std::vector<float>& x, size_t from) {
    double s = 0.0;
    for (size_t i = from; i < x.size(); ++i) s += double(x[i]) * x[i];
    return x.size() > from ? std::sqrt(s / double(x.size() - from)) : 0.0;
}

struct Effect {
    size_t block{48};
    size_t calls{0};
    bool   wrong_size{false};
    std::vector<float> seen;  // left channel of every input block (effect rate)
};

// Runs `seconds` of a device-rate sine through a passthrough effect at
// `effect_rate`, with random device callback sizes in [lo, hi].
struct RunResult {
    std::vector<float> dev_out;   // left channel, device rate
    std::vector<float> eff_in;    // left channel, effect rate
    size_t   calls{0};
    bool     wrong_size{false};
    uint32_t underruns{0};
    unsigned long allocs{0};
    size_t   device_frames{0};
};

static RunResult run_sine(uint32_t device_rate, uint32_t effect_rate, double freq,
                          double seconds, size_t lo, size_t hi, size_t block = 48) {
    RunResult res;
    RateAdapter ad;
    ad.configure(block, hi, device_rate, effect_rate);
    const size_t total = static_cast<size_t>(seconds * device_rate);
    res.dev_out.reserve(total);
    res.eff_in.reserve(static_cast<size_t>(seconds * effect_rate) + 4096);
    std::vector<float> in(hi * 2), out(hi * 2);
    std::mt19937 rng(1234);
    std::uniform_int_distribution<size_t> dist(lo, hi);
    double phase = 0.0;

    auto effect = [&](const float* bin, float* bout) {
        ++res.calls;
        for (size_t i = 0; i < block; ++i) {
            res.eff_in.push_back(bin[2 * i]);  // reserved: no allocation
            bout[2 * i]     = bin[2 * i];
            bout[2 * i + 1] = bin[2 * i + 1];
        }
    };

    g_allocs = 0;
    while (res.device_frames < total) {
        const size_t n = dist(rng);
        for (size_t i = 0; i < n; ++i) {
            const float s = 0.5f * static_cast<float>(std::sin(2.0 * kPi * phase));
            in[2 * i] = in[2 * i + 1] = s;
            phase += freq / device_rate;
            if (phase >= 1.0) phase -= 1.0;
        }
        g_count_allocs = true;
        ad.run(in.data(), out.data(), n, effect);
        g_count_allocs = false;
        for (size_t i = 0; i < n; ++i) res.dev_out.push_back(out[2 * i]);
        res.device_frames += n;
    }
    res.allocs    = g_allocs.load();
    res.underruns = ad.underruns();
    return res;
}

static void test_passthrough_every_rate() {
    std::printf("\n-- 1 kHz through a passthrough effect at every v9 rate (device 48 kHz) --\n");
    const uint32_t rates[] = {8000, 16000, 32000, 48000, 96000, 192000};
    for (uint32_t er : rates) {
        RunResult r = run_sine(48000, er, 1000.0, 2.0, 64, 512);
        char m[160];
        const double f_eff = measure_freq(r.eff_in, er, er / 10);
        const double f_dev = measure_freq(r.dev_out, 48000, 4800);
        std::snprintf(m, sizeof(m), "effect @ %u Hz sees %.2f Hz (1 kHz ±0.5%%)", er, f_eff);
        CHECK(std::fabs(f_eff - 1000.0) < 5.0, m);
        std::snprintf(m, sizeof(m), "device gets %.2f Hz back from the %u Hz effect", f_dev, er);
        CHECK(std::fabs(f_dev - 1000.0) < 5.0, m);
        const double lvl = rms(r.dev_out, 4800) / (0.5 / std::sqrt(2.0));
        std::snprintf(m, sizeof(m), "level through %u Hz is %.3f of the input (±3%%)", er, lvl);
        CHECK(std::fabs(lvl - 1.0) < 0.03, m);
        const double expect_calls = r.device_frames * (double(er) / 48000.0) / 48.0;
        std::snprintf(m, sizeof(m), "effect called %zu times at %u Hz (expected %.0f ±3)", r.calls, er, expect_calls);
        CHECK(std::fabs(double(r.calls) - expect_calls) <= 3.0, m);
        std::snprintf(m, sizeof(m), "no underrun at %u Hz (%u)", er, r.underruns);
        CHECK(r.underruns == 0, m);
        std::snprintf(m, sizeof(m), "no heap allocation on the audio path at %u Hz (%lu)", er, r.allocs);
        CHECK(r.allocs == 0, m);
    }
}

static void test_other_device_rate() {
    std::printf("\n-- non-integer ratios: device 44.1 kHz --\n");
    const uint32_t rates[] = {8000, 48000, 192000};
    for (uint32_t er : rates) {
        RunResult r = run_sine(44100, er, 1000.0, 2.0, 32, 1024);
        char m[160];
        const double f_dev = measure_freq(r.dev_out, 44100, 4410);
        std::snprintf(m, sizeof(m), "44.1 kHz device ⇄ %u Hz effect: %.2f Hz, %u underruns",
                      er, f_dev, r.underruns);
        CHECK(std::fabs(f_dev - 1000.0) < 5.0 && r.underruns == 0, m);
    }
}

static void test_long_run_no_drift() {
    std::printf("\n-- 60 s at 8 kHz and 192 kHz: no underrun, no drift --\n");
    for (uint32_t er : {8000u, 192000u}) {
        RunResult r = run_sine(48000, er, 440.0, 60.0, 1, 2048, 4);
        char m[160];
        // Expected effect frames lag the device by the input kernel's fixed
        // delay (≈ 9 device frames, ×4 at 192 kHz), never by a growing amount.
        const double r_eff        = double(er) / 48000.0;
        const double expect_calls = r.device_frames * r_eff / 4.0;
        const double delay_calls  = 10.0 * r_eff / 4.0;
        std::snprintf(m, sizeof(m), "%u Hz, block 4, callbacks 1..2048: %u underruns, %zu calls (expected %.0f, kernel delay %.0f)",
                      er, r.underruns, r.calls, expect_calls, delay_calls);
        CHECK(r.underruns == 0 && double(r.calls) <= expect_calls + 1.0
              && double(r.calls) >= expect_calls - delay_calls - 3.0, m);
    }
}

static void test_bypass_is_block_adapter() {
    std::printf("\n-- equal rates: bypass is exactly BlockAdapter --\n");
    RateAdapter ra;
    BlockAdapter ba;
    ra.configure(48, 512, 48000, 48000);
    ba.configure(48, 512);
    CHECK(ra.bypass(), "48 kHz device and effect: bypass()");
    std::vector<float> in(512 * 2), o1(512 * 2), o2(512 * 2);
    bool same = true;
    float v = 0.f;
    auto fx = [](const float* bi, float* bo) { for (int i = 0; i < 96; ++i) bo[i] = bi[i] * 0.5f + 0.1f; };
    for (int k = 0; k < 50; ++k) {
        const size_t n = 37 + (k * 61) % 450;
        for (size_t i = 0; i < n * 2; ++i) in[i] = (v += 0.001f);
        ra.run(in.data(), o1.data(), n, fx);
        ba.run(in.data(), o2.data(), n, fx);
        for (size_t i = 0; i < n * 2; ++i) if (o1[i] != o2[i]) same = false;
    }
    CHECK(same, "bypassed RateAdapter output is bit-identical to BlockAdapter's");
}

static void test_anti_aliasing() {
    std::printf("\n-- 192 kHz effect → 48 kHz device: content above 24 kHz is filtered --\n");
    RateAdapter ad;
    ad.configure(48, 256, 48000, 192000);
    double ph = 0.0;
    auto tone30k = [&](const float*, float* bo) {
        for (int i = 0; i < 48; ++i) {
            const float s = 0.5f * static_cast<float>(std::sin(2.0 * kPi * ph));
            bo[2 * i] = bo[2 * i + 1] = s;
            ph += 30000.0 / 192000.0;
            if (ph >= 1.0) ph -= 1.0;
        }
    };
    std::vector<float> out(256 * 2), left;
    for (int k = 0; k < 400; ++k) {
        ad.run(nullptr, out.data(), 256, tone30k);
        for (size_t i = 0; i < 256; ++i) left.push_back(out[2 * i]);
    }
    const double db = 20.0 * std::log10(std::max(rms(left, 4800), 1e-12) / (0.5 / std::sqrt(2.0)));
    char m[120];
    std::snprintf(m, sizeof(m), "a 30 kHz tone is attenuated to %.1f dB (< -40 dB) instead of aliasing", db);
    CHECK(db < -40.0, m);
}

static void test_resampler_counts() {
    std::printf("\n-- Resampler frame accounting --\n");
    Resampler rs;
    rs.configure(48000, 8000, 4800);
    std::vector<float> in(4800 * 2, 0.25f), out(2000 * 2);
    size_t produced = 0;
    for (int k = 0; k < 10; ++k) {
        rs.push(in.data(), 4800);
        const size_t avail = rs.outputAvailable();
        const size_t got = rs.pull(out.data(), 2000);
        if (got != avail) { CHECK(false, "outputAvailable() matches what pull() produces"); return; }
        produced += got;
    }
    char m[120];
    std::snprintf(m, sizeof(m), "48000 frames at 48→8 kHz yield %zu (8000 minus the kernel delay)", produced);
    CHECK(produced <= 8000 && produced + rs.halfTaps() / 6 + 2 >= 8000, m);
    CHECK(std::fabs(out[0] - 0.25f) < 1e-4f, "DC passes at unity gain");
    rs.reset();
    CHECK(rs.outputAvailable() == 0, "reset() empties the history");
}

int main() {
    std::printf("=== Resampler / RateAdapter (M104, FR-DEV-52) ===\n");
    test_resampler_counts();
    test_bypass_is_block_adapter();
    test_passthrough_every_rate();
    test_other_device_rate();
    test_long_run_no_drift();
    test_anti_aliasing();
    std::printf("\nResult: %s\n", failures == 0 ? "all passed" : "FAILURES");
    return failures == 0 ? 0 : 1;
}
