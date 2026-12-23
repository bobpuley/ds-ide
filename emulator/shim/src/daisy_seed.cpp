#include "daisy/daisy_seed_class.h"
#include "daisy/led.h"
#include "daisy/logger.h"
#include "emulator_state.h"
#include "launch_args.h"
#include "engine_notify.h"
#include "status_json.h"
#include <cstdarg>
#include <cstdio>

namespace daisy {

void DaisySeed::Configure() {}

void DaisySeed::Init() {}

void DaisySeed::SetAudioBlockSize(size_t block_size) {
    daisy_emu::g_state.block_size.store(block_size);
}

// v9 SaiHandle::Impl::GetSampleRate() values.
static float sai_rate_hz(SaiHandle::Config::SampleRate sr) {
    using SR = SaiHandle::Config::SampleRate;
    switch (sr) {
        case SR::SAI_8KHZ:   return 8000.f;
        case SR::SAI_16KHZ:  return 16000.f;
        case SR::SAI_32KHZ:  return 32000.f;
        case SR::SAI_48KHZ:  return 48000.f;
        case SR::SAI_96KHZ:  return 96000.f;
        case SR::SAI_192KHZ: return 192000.f;
    }
    return 48000.f;  // out-of-range cast: v9's SAI init would fail; keep the default
}

// FR-DEV-52. The rate is the effect rate (g_state.sample_rate); the audio
// engine resamples to and from the host device rate. v9 documents "audio must
// be stopped for this to work" — on the board a change while running
// re-initialises the SAI without restarting DMA. The emulator applies it on
// the next block instead (the engine restarts its mode loop via
// config_generation) and warns, so the effect still runs at the rate it
// asked for and the developer learns hardware needs StopAudio() first.
void DaisySeed::SetAudioSampleRate(SaiHandle::Config::SampleRate samplerate) {
    using daisy_emu::g_state;
    const float hz = sai_rate_hz(samplerate);
    if (g_state.sample_rate.load() == hz) return;

    bool started;
    {
        std::lock_guard<std::mutex> lk(g_state.callback_mutex);
        started = g_state.callback_set;
    }
    daisy_emu::notify_engine([hz] {
        g_state.sample_rate.store(hz);
        g_state.config_generation.fetch_add(1);
    });

    std::lock_guard<std::mutex> lk(g_state.send_mutex);
    if (!g_state.send_ipc) return;
    if (started) {
        char buf[160];
        std::snprintf(buf, sizeof(buf),
            "{\"type\":\"event\",\"kind\":\"sample_rate_after_start\","
            "\"engineSampleRate\":%.0f,\"deviceSampleRate\":%.0f}",
            static_cast<double>(hz),
            static_cast<double>(g_state.device_sample_rate.load()));
        g_state.send_ipc(buf);
    }
    g_state.send_ipc(daisy_emu::build_status_json());
}

float DaisySeed::AudioSampleRate() {
    return daisy_emu::g_state.sample_rate.load();
}

float DaisySeed::AudioCallbackRate() {
    const auto bs = daisy_emu::g_state.block_size.load();
    return daisy_emu::g_state.sample_rate.load() / static_cast<float>(bs > 0 ? bs : 1);
}

dsy_gpio_pin DaisySeed::GetPin(uint8_t pin_num) {
    dsy_gpio_pin p{};
    p.pin = pin_num;
    return p;
}

// FR-QA-EMU-3: warn (once per repeat call) if the effect calls StartAudio()
// more than once — the second call silently overriding the first previously
// went unnoticed since callback_set was never reset to false.
static void warn_if_start_audio_repeated() {
    if (!daisy_emu::g_state.callback_set) return;
    std::lock_guard<std::mutex> lk(daisy_emu::g_state.send_mutex);
    if (daisy_emu::g_state.send_ipc)
        daisy_emu::g_state.send_ipc(
            "{\"type\":\"event\",\"kind\":\"start_audio_repeated\"}");
}

void DaisySeed::StartAudio(AudioHandle::InterleavingAudioCallback cb) {
    std::lock_guard<std::mutex> lk(daisy_emu::g_state.callback_mutex);
    warn_if_start_audio_repeated();
    // Null the other overload's pointer (FR-QA-EMU-3) so a prior StartAudio()
    // call of the other form can never remain latched alongside this one.
    daisy_emu::g_state.block_cb.store(nullptr, std::memory_order_relaxed);
    daisy_emu::g_state.interleaving_cb.store(cb, std::memory_order_relaxed);
    daisy_emu::g_state.callback_set = true;
    daisy_emu::g_state.callback_cv.notify_one();
}

void DaisySeed::StartAudio(AudioHandle::AudioCallback cb) {
    std::lock_guard<std::mutex> lk(daisy_emu::g_state.callback_mutex);
    warn_if_start_audio_repeated();
    daisy_emu::g_state.interleaving_cb.store(nullptr, std::memory_order_relaxed);
    daisy_emu::g_state.block_cb.store(cb, std::memory_order_relaxed);
    daisy_emu::g_state.callback_set = true;
    daisy_emu::g_state.callback_cv.notify_one();
}

static_assert(static_cast<int>(DaisySeed::BoardVersion::DAISY_SEED_3) + 1 == daisy_emu::kBoardVersionCount,
              "launch_args.h board names must match DaisySeed::BoardVersion");

DaisySeed::BoardVersion DaisySeed::CheckBoardVersion() {
    const int v = daisy_emu::g_state.board_version.load();
    return (v >= 0 && v < daisy_emu::kBoardVersionCount) ? static_cast<BoardVersion>(v)
                                                         : BoardVersion::DAISY_SEED_1_1;
}

void DaisySeed::SetLed(bool state) {
    emit_led_change(daisy_emu::EmulatorState::kOnboardLedPin, state);
}

// FR-DEV-54: the one output path for DaisySeed::PrintLine and every
// printing Logger<> destination.
void logger_detail::vprint(const char* format, va_list va, bool newline) {
    std::vprintf(format, va);
    // Hardware's UART/USB-CDC logger terminates lines with \r\n, not a bare
    // \n (FR-QA-EMU-7).
    if (newline) std::fputs(LOGGER_NEWLINE, stdout);
    // stdout is a pipe to the extension, hence fully buffered: without this,
    // the text appeared only once 4 KB had piled up or the emulator exited.
    std::fflush(stdout);
}

void DaisySeed::PrintLine(const char* fmt, ...) {
    va_list args;
    va_start(args, fmt);
    logger_detail::vprint(fmt, args, true);
    va_end(args);
}

}  // namespace daisy
