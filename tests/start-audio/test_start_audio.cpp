// Unit tests for FR-QA-EMU-3: DaisySeed::StartAudio() registration reflects
// the most recent call.
//
// Previously each overload set its own callback pointer without clearing the
// other, so calling StartAudio(interleaving) then StartAudio(block) left both
// pointers non-null — the audio engine's use_block flag was latched once at
// startup, so the "real" active overload depended on evaluation order rather
// than which one was called last. Now each overload nulls the other, and a
// repeated call emits a warning event.

#include "daisy/daisy_seed_class.h"
#include "emulator_state.h"

#include <cstdio>
#include <type_traits>
#include <string>
#include <vector>

namespace daisy_emu { EmulatorState g_state; }

static int failures = 0;
#define CHECK(cond, msg) do { \
    if (!(cond)) { std::printf("  FAIL  %s\n", msg); ++failures; } \
    else         { std::printf("  PASS  %s\n", msg); } \
} while (0)

static void interleaving_cb_a(daisy::AudioHandle::InterleavingInputBuffer,
                              daisy::AudioHandle::InterleavingOutputBuffer, size_t) {}
static void interleaving_cb_b(daisy::AudioHandle::InterleavingInputBuffer,
                              daisy::AudioHandle::InterleavingOutputBuffer, size_t) {}
static void block_cb_a(daisy::AudioHandle::InputBuffer,
                       daisy::AudioHandle::OutputBuffer, size_t) {}

static void reset_state() {
    daisy_emu::g_state.interleaving_cb.store(nullptr);
    daisy_emu::g_state.block_cb.store(nullptr);
    daisy_emu::g_state.callback_set = false;
}

// ---- FR-DEV-52: SaiHandle sample rates and SetAudioSampleRate ------------

using daisy::SaiHandle;
using SR = SaiHandle::Config::SampleRate;

// v9 order (per/sai.h) — user code may store or compare the raw values.
static_assert(static_cast<int>(SR::SAI_8KHZ) == 0, "SAI_8KHZ is first");
static_assert(static_cast<int>(SR::SAI_16KHZ) == 1, "SAI_16KHZ");
static_assert(static_cast<int>(SR::SAI_32KHZ) == 2, "SAI_32KHZ");
static_assert(static_cast<int>(SR::SAI_48KHZ) == 3, "SAI_48KHZ");
static_assert(static_cast<int>(SR::SAI_96KHZ) == 4, "SAI_96KHZ");
static_assert(static_cast<int>(SR::SAI_192KHZ) == 5, "SAI_192KHZ is last");
static_assert(!std::is_convertible<SR, int>::value, "SampleRate is an enum class, as in v9");
// v9 signature: void DaisySeed::SetAudioSampleRate(SaiHandle::Config::SampleRate)
static_assert(std::is_same<decltype(&daisy::DaisySeed::SetAudioSampleRate),
                           void (daisy::DaisySeed::*)(SR)>::value,
              "SetAudioSampleRate has v9's signature");

static size_t count_containing(const std::vector<std::string>& v, const char* needle) {
    size_t n = 0;
    for (const auto& s : v) if (s.find(needle) != std::string::npos) ++n;
    return n;
}

static void test_set_audio_sample_rate(daisy::DaisySeed& hw) {
    std::printf("\n--- SetAudioSampleRate (FR-DEV-52) ---\n");
    reset_state();
    daisy_emu::g_state.sample_rate.store(48000.f);
    daisy_emu::g_state.device_sample_rate.store(48000.f);
    hw.SetAudioBlockSize(48);

    std::vector<std::string> sent;
    {
        std::lock_guard<std::mutex> lk(daisy_emu::g_state.send_mutex);
        daisy_emu::g_state.send_ipc = [&sent](std::string msg) { sent.push_back(std::move(msg)); };
    }

    const struct { SR sr; float hz; } rates[] = {
        {SR::SAI_8KHZ, 8000.f},   {SR::SAI_16KHZ, 16000.f}, {SR::SAI_32KHZ, 32000.f},
        {SR::SAI_48KHZ, 48000.f}, {SR::SAI_96KHZ, 96000.f}, {SR::SAI_192KHZ, 192000.f},
    };
    for (const auto& r : rates) {
        hw.SetAudioSampleRate(r.sr);
        char msg[96];
        std::snprintf(msg, sizeof(msg), "AudioSampleRate() is %.0f Hz after SetAudioSampleRate", r.hz);
        CHECK(hw.AudioSampleRate() == r.hz, msg);
        std::snprintf(msg, sizeof(msg), "AudioCallbackRate() is %.0f / 48 at %.0f Hz", r.hz, r.hz);
        CHECK(hw.AudioCallbackRate() == r.hz / 48.f, msg);
    }
    CHECK(daisy_emu::g_state.device_sample_rate.load() == 48000.f,
          "the host device rate is untouched by SetAudioSampleRate");

    // Block size changed after the rate: the callback rate follows both.
    hw.SetAudioSampleRate(SR::SAI_96KHZ);
    hw.SetAudioBlockSize(32);
    CHECK(hw.AudioCallbackRate() == 3000.f, "AudioCallbackRate() = 96000 / 32 after SetAudioBlockSize");
    hw.SetAudioBlockSize(48);

    CHECK(count_containing(sent, "sample_rate_after_start") == 0,
          "no warning when the rate is set before StartAudio()");
    CHECK(count_containing(sent, "\"type\":\"status\"") > 0,
          "a rate change reports the new rate in a status message");
    CHECK(!sent.empty() && sent.back().find("\"sampleRate\":96000") != std::string::npos,
          "the last status carries the effect rate");

    // A rate change wakes the engine so it restarts at the new rate.
    const uint64_t gen_before = daisy_emu::g_state.config_generation.load();
    hw.SetAudioSampleRate(SR::SAI_192KHZ);
    CHECK(daisy_emu::g_state.config_generation.load() != gen_before,
          "SetAudioSampleRate bumps config_generation (engine re-reads the rate)");

    // Setting the same rate again changes nothing and reports nothing.
    sent.clear();
    const uint64_t gen_same = daisy_emu::g_state.config_generation.load();
    hw.SetAudioSampleRate(SR::SAI_192KHZ);
    CHECK(sent.empty() && daisy_emu::g_state.config_generation.load() == gen_same,
          "setting the current rate again is a no-op");

    // After StartAudio(): applied (decision 2026-12-20) with a warning,
    // because on hardware v9 requires StopAudio() first.
    hw.SetAudioSampleRate(SR::SAI_48KHZ);
    hw.StartAudio(block_cb_a);
    sent.clear();
    hw.SetAudioSampleRate(SR::SAI_96KHZ);
    CHECK(hw.AudioSampleRate() == 96000.f, "a rate set after StartAudio() still takes effect");
    CHECK(count_containing(sent, "sample_rate_after_start") == 1,
          "a rate change after StartAudio() emits one sample_rate_after_start warning");
    CHECK(count_containing(sent, "\"engineSampleRate\":96000") == 1
          && count_containing(sent, "\"deviceSampleRate\":48000") == 1,
          "the warning names the new effect rate and the device rate");

    {
        std::lock_guard<std::mutex> lk(daisy_emu::g_state.send_mutex);
        daisy_emu::g_state.send_ipc = nullptr;
    }
    daisy_emu::g_state.sample_rate.store(48000.f);
}

int main() {
    std::printf("=== DaisySeed::StartAudio unit tests (M41 / FR-QA-EMU-3) ===\n\n");

    // ---- First StartAudio(interleaving) call sets exactly one pointer -----
    reset_state();
    daisy::DaisySeed hw;
    hw.StartAudio(interleaving_cb_a);
    CHECK(daisy_emu::g_state.interleaving_cb.load() == interleaving_cb_a,
          "interleaving_cb set to the registered callback");
    CHECK(daisy_emu::g_state.block_cb.load() == nullptr,
          "block_cb stays null after an interleaving StartAudio()");
    CHECK(daisy_emu::g_state.callback_set, "callback_set becomes true");

    // ---- Switching overloads nulls the previous one ------------------------
    reset_state();
    hw.StartAudio(interleaving_cb_a);
    hw.StartAudio(block_cb_a);
    CHECK(daisy_emu::g_state.block_cb.load() == block_cb_a,
          "block_cb set after a subsequent block-form StartAudio()");
    CHECK(daisy_emu::g_state.interleaving_cb.load() == nullptr,
          "interleaving_cb is nulled once the block-form overload is registered");

    // Reverse direction: block then interleaving.
    reset_state();
    hw.StartAudio(block_cb_a);
    hw.StartAudio(interleaving_cb_a);
    CHECK(daisy_emu::g_state.interleaving_cb.load() == interleaving_cb_a,
          "interleaving_cb set after a subsequent interleaving-form StartAudio()");
    CHECK(daisy_emu::g_state.block_cb.load() == nullptr,
          "block_cb is nulled once the interleaving-form overload is registered");

    // ---- A repeated StartAudio() call fires a warning event ----------------
    reset_state();
    std::vector<std::string> sent;
    {
        std::lock_guard<std::mutex> lk(daisy_emu::g_state.send_mutex);
        daisy_emu::g_state.send_ipc = [&sent](std::string msg) { sent.push_back(std::move(msg)); };
    }
    hw.StartAudio(interleaving_cb_a);
    CHECK(sent.empty(), "the first StartAudio() call does not emit a warning");
    hw.StartAudio(interleaving_cb_b);
    CHECK(sent.size() == 1, "a second StartAudio() call emits exactly one warning event");
    if (!sent.empty()) {
        CHECK(sent[0].find("start_audio_repeated") != std::string::npos,
              "the warning event names the repeated-StartAudio condition");
    }
    CHECK(daisy_emu::g_state.interleaving_cb.load() == interleaving_cb_b,
          "the second call's callback still takes effect despite the warning");

    test_set_audio_sample_rate(hw);

    std::printf("\nResult: %s\n", failures == 0 ? "all passed" : "FAILURES");
    return failures == 0 ? 0 : 1;
}
