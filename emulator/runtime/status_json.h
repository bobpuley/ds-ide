#pragma once
// The `status` IPC message (running flag, effect sample rate, block size).
// Sent on connect (ipc_server.cpp) and whenever the effect changes its
// sample rate (DaisySeed::SetAudioSampleRate, FR-DEV-52), so the extension's
// scope time base and spectrum axis follow the effect rate.

#include "emulator_state.h"

#include <cstdio>
#include <string>

namespace daisy_emu {

inline std::string build_status_json() {
    char buf[256];
    std::snprintf(buf, sizeof(buf),
        "{\"type\":\"status\",\"running\":%s,\"sampleRate\":%.1f,\"blockSize\":%zu}",
        g_state.transport_running.load() ? "true" : "false",
        static_cast<double>(g_state.sample_rate.load()),
        g_state.block_size.load());
    return buf;
}

}  // namespace daisy_emu
