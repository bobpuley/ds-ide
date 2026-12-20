#pragma once
#include <cstddef>
#include "daisy/midi_parser.h"  // v9's midi.h makes MidiParser visible too

// MidiUartHandler host shim (MIDI TRS, M47/FR-DEV-16). Fixed to USART1
// (D13-D14) — the board's only canonical MIDI-TRS UART
// (02_assumptions-and-risks.md scopes "or an alternative UART" out of v14).
//
// The emulator has no UART: the IPC-dispatch thread feeds each incoming
// message's bytes through daisy::MidiParser (v9's parser, FR-DEV-50) as they
// arrive (see ipc_server.cpp's `midiEvent` handler) and queues the parsed
// events on EmulatorState::midi_in_queue. Listen() is therefore a no-op
// (same call shape as libDaisy, so effect code is unaffected) and
// HasEvents()/PopEvent() drain that queue.
namespace daisy {

class MidiUartHandler {
public:
    // FR-DEV-49: libDaisy's MidiHandler<MidiUartTransport>::Init(Config) has
    // no default argument and its Config no Defaults(); a default-constructed
    // Config is USART1, TX = D13, RX = D14.
    struct Config {};

    void Init(Config config) { (void)config; }

    // No-op: parsing already happened at IPC-receipt time (see runtime/midi_bytes.h).
    void Listen() {}

    bool HasEvents() const;
    MidiEvent PopEvent();

    // FR-MIDI-1: mirrors MidiUsbHandler::SendMessage — see that declaration
    // for the byte-triplet parsing/shorter-message contract shared by both
    // transports.
    void SendMessage(uint8_t* buff, size_t size);
};

}  // namespace daisy
