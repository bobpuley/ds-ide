#include "midi_input.h"

#include <cstdio>
#include <mutex>

#include "emulator_state.h"
#include "midi_bytes.h"

namespace daisy_emu {

extern EmulatorState g_state;

void deliver_midi_input(uint8_t status, uint8_t data1, uint8_t data2) {
    std::lock_guard<std::mutex> lk(g_state.midi_input_mutex);

    daisy::MidiEvent last{};
    feed_midi_message(g_state.midi_in_parser, status, data1, data2, [&](const daisy::MidiEvent& parsed) {
        last = parsed;
        daisy::MidiEvent ev = parsed;
        // As v9's MidiHandler::Parse: real-time events go to the
        // StartReceiveRt callback when there is one, else to the queue.
        if (ev.type == daisy::SystemRealTime && g_state.midi_rt_callbacks.dispatch(ev)) return;
        if (!g_state.midi_in_queue.push(ev))
            g_state.midi_in_drops.fetch_add(1, std::memory_order_relaxed);
    });

    // Reported whether or not the effect has drained the queue yet, so the
    // message monitor (FR-DEV-18) shows traffic as it arrives.
    char buf[96];
    std::snprintf(buf, sizeof(buf),
        "{\"type\":\"midiRx\",\"status\":%u,\"data1\":%u,\"data2\":%u,\"channel\":%d,\"midiType\":%d}",
        status, data1, data2, last.channel, static_cast<int>(last.type));
    if (!g_state.midi_rx_queue.push(buf))
        g_state.midi_rx_queue_drops.fetch_add(1, std::memory_order_relaxed);
}

}  // namespace daisy_emu
