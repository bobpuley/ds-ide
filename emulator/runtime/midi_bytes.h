#pragma once
#include <cstddef>
#include <cstdint>
#include "daisy/midi_parser.h"

// Emulator-side helpers around daisy::MidiParser (FR-DEV-50). Not part of the
// libDaisy API, so they live in daisy_emu, not in a shim header.
//
// The `midiEvent` IPC message and SendMessage() both carry a fixed
// status/data1/data2 triplet. Feeding all three bytes to a byte-stream parser
// would turn the unused third byte of a two-byte message into a running-status
// message, so only as many bytes as the status byte's message has are fed.
namespace daisy_emu {

/** Bytes in the MIDI message that starts with `status` (status included), or
 *  0 if `status` is a data byte. SysEx (F0) counts as 1: a triplet can only
 *  carry its start. */
inline size_t midi_message_length(uint8_t status) {
    if (status < 0x80) return 0;
    if (status < 0xF0) {
        const uint8_t kind = status & 0xF0;
        return (kind == 0xC0 || kind == 0xD0) ? 2 : 3;
    }
    switch (status) {
        case 0xF1: case 0xF3: return 2;
        case 0xF2:            return 3;
        default:              return 1;
    }
}

/** Feeds the message's bytes from a triplet to `parser`, calling
 *  `on_event(const daisy::MidiEvent&)` for every event it completes. */
template <typename OnEvent>
inline void feed_midi_message(daisy::MidiParser& parser, uint8_t status, uint8_t data1, uint8_t data2,
                              OnEvent&& on_event) {
    const uint8_t bytes[3] = {status, data1, data2};
    const size_t  n        = midi_message_length(status);
    for (size_t i = 0; i < n; ++i) {
        daisy::MidiEvent ev{};
        if (parser.Parse(bytes[i], &ev)) on_event(ev);
    }
}

/** Classifies one self-contained message with a fresh parser (no running
 *  status). Returns false, leaving `out` as a default MessageLast event, if
 *  the triplet completes no event. */
inline bool classify_midi_message(uint8_t status, uint8_t data1, uint8_t data2, daisy::MidiEvent& out) {
    daisy::MidiParser parser;
    parser.Init();
    out = daisy::MidiEvent{};
    bool parsed = false;
    feed_midi_message(parser, status, data1, data2, [&](const daisy::MidiEvent& ev) {
        out    = ev;
        parsed = true;
    });
    return parsed;
}

}  // namespace daisy_emu
